import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import type { PricingSnapshot } from '../pricing/contracts';
import { PricingRepository } from '../pricing/repository';
import type { RegistrationInput } from './contracts';

type RegistrationRow = RowDataPacket & {
  id: string;
  branchName: string;
  fullName: string;
  vehicleClasses: string;
  registeredOn: string;
  cardIssuedAt: string | null;
  pricing: PricingSnapshot | null;
};

type RequestRow = RegistrationRow & { requestHash: string; createdBy: string };

const columns = `CAST(r.id AS CHAR) AS id, b.name AS branchName, r.full_name AS fullName, r.vehicle_classes AS vehicleClasses,
                 DATE_FORMAT(r.registered_on, '%Y-%m-%d') AS registeredOn,
                 DATE_FORMAT(r.card_issued_at, '%Y-%m-%dT%H:%i:%sZ') AS cardIssuedAt, JSON_EXTRACT(r.application, '$.pricing') AS pricing`;
const from = 'FROM learner_registrations r JOIN branches b ON b.id = r.branch_id';

function summary(row: RegistrationRow) {
  return {
    id: row.id,
    reference: `RS-${row.id.padStart(6, '0')}`,
    fullName: row.fullName,
    branchName: row.branchName,
    vehicleClasses: row.vehicleClasses,
    registeredOn: row.registeredOn,
    cardIssuedAt: row.cardIssuedAt,
    pricing: row.pricing,
  };
}

@Injectable()
export class RegistrationRepository {
  constructor(private readonly connections: Connections, private readonly pricing: PricingRepository) {}

  async assertBranchExists(branchId: string) {
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>('SELECT id FROM branches WHERE id = ?', [branchId]);
    if (!rows.length) throw new NotFoundException('Branch not found');
  }

  async assertRegistrationExists(branchId: string, id: string) {
    const row = await this.find(this.connections.mysql, branchId, id);
    if (!row) throw new NotFoundException('Registration not found');
  }

  async recent(branchId: string, before?: string) {
    const [rows] = await this.connections.mysql.execute<RegistrationRow[]>(
      `SELECT ${columns} ${from} WHERE r.branch_id = ? ${before ? 'AND r.id < CAST(? AS UNSIGNED)' : ''} ORDER BY r.id DESC LIMIT 51`,
      before ? [branchId, before] : [branchId],
    );
    const items = rows.slice(0, 50).map(summary);
    return { items, nextBefore: rows.length > 50 ? items.at(-1)?.id : undefined };
  }

  async create(branchId: string, staffId: string, input: RegistrationInput) {
    const { requestId, fullName, registeredOn, vehicleClasses, packageId, packageRevision, discountRequested, ...application } = input;
    const requestHash = createHash('sha256').update(JSON.stringify([branchId, input])).digest('hex');
    const existing = await this.findRequest(branchId, requestId, staffId, requestHash);
    if (existing) return existing;

    const pricing = packageId && packageRevision ? await this.pricing.quote(packageId, packageRevision, discountRequested === true) : null;
    const classCodes = pricing ? pricing.lessons.map(({ code }) => code).join(' + ') : vehicleClasses;
    if (!classCodes) throw new BadRequestException('Select vehicle classes');
    await this.connections.mysql.execute(
      `INSERT INTO learner_registrations
       (branch_id, request_id, request_hash, registered_on, full_name, vehicle_classes, application, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE request_id = learner_registrations.request_id`,
      [branchId, requestId, requestHash, registeredOn, fullName, classCodes, JSON.stringify({ ...application, pricing }), staffId],
    );
    const registered = await this.findRequest(branchId, requestId, staffId, requestHash);
    if (!registered) throw new ConflictException('This submission has already been used. Start a new application.');
    return registered;
  }

  private async findRequest(branchId: string, requestId: string, staffId: string, requestHash: string) {
    const [rows] = await this.connections.mysql.execute<RequestRow[]>(
      `SELECT ${columns}, r.request_hash AS requestHash, r.created_by AS createdBy ${from} WHERE r.request_id = ? AND r.branch_id = ?`,
      [requestId, branchId],
    );
    const row = rows[0];
    if (!row) return null;
    if (row.requestHash !== requestHash || row.createdBy !== staffId) {
      throw new ConflictException('This submission has already been used. Start a new application.');
    }
    return summary(row);
  }

  async getIssuedCard(branchId: string, id: string) {
    type CardRow = RegistrationRow & { address: string; telephone: string; nic: string };
    const [rows] = await this.connections.mysql.execute<CardRow[]>(
      `SELECT ${columns},
        JSON_UNQUOTE(JSON_EXTRACT(r.application, '$.address')) AS address,
        JSON_UNQUOTE(JSON_EXTRACT(r.application, '$.personalPhone')) AS telephone,
        JSON_UNQUOTE(JSON_EXTRACT(r.application, '$.nic')) AS nic
       ${from} WHERE r.branch_id = ? AND r.id = CAST(? AS UNSIGNED) AND r.card_issued_at IS NOT NULL`,
      [branchId, id],
    );
    const card = rows[0];
    if (!card) throw new NotFoundException('Issued student card not found');
    return { ...summary(card), address: card.address, telephone: card.telephone, nic: card.nic };
  }

  async issueCard(branchId: string, id: string, staffId: string) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await db.execute(
        `UPDATE learner_registrations SET card_issued_by = ?, card_issued_at = UTC_TIMESTAMP()
         WHERE id = CAST(? AS UNSIGNED) AND branch_id = ? AND card_issued_at IS NULL`, [staffId, id, branchId],
      );
      const row = await this.find(db, branchId, id);
      if (!row) throw new NotFoundException('Registration not found');
      await db.commit();
      return summary(row);
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  private async find(db: Pick<PoolConnection, 'execute'>, branchId: string, id: string) {
    const [rows] = await db.execute<RegistrationRow[]>(
      `SELECT ${columns} ${from} WHERE r.id = CAST(? AS UNSIGNED) AND r.branch_id = ?`, [id, branchId],
    );
    return rows[0];
  }
}
