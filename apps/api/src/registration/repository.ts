import { learnerNotice, registrationWelcome } from '../messaging/learner-notices';
import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import type { PricingSnapshot } from '../pricing/contracts';
import { PricingRepository } from '../pricing/repository';
import { registrationIdSchema, type RegistrationInput } from './contracts';

type RegistrationRow = RowDataPacket & {
  branchId: string;
  id: string;
  branchName: string;
  fullName: string;
  vehicleClasses: string;
  registeredOn: string;
  cardIssuedAt: string | null;
  pricing: PricingSnapshot | null;
};

export const dmtQueueSchema = z.enum(['all', 'missing', 'follow-up', 'issued', 'arrange', 'results', 'ready']);
const queueConditions = {
  all: '',
  missing: 'AND COALESCE(missingDocuments, 0) > 0 AND licenceIssuedOn IS NULL',
  'follow-up': 'AND followUpOn IS NOT NULL AND licenceIssuedOn IS NULL',
  arrange: "AND missingDocuments <= 0 AND NOT practicalPassed AND NOT hasScheduled AND licenceIssuedOn IS NULL",
  results: "AND needsResult AND licenceIssuedOn IS NULL",
  ready: "AND practicalPassed AND paperwork='Accepted' AND licenceIssuedOn IS NULL",
  issued: 'AND licenceIssuedOn IS NOT NULL',
};

export const registrationDraftSchema = z.object({
  requestId: z.uuid(),
  enquiryId: z.uuid().optional(),
  values: z.partialRecord(z.enum([
    'legacyReference','registeredOn','referredBy','theoryMedium','initialsName','fullName','address','personalPhone','email',
    'birthDate','sex','customSex','nic','nicIssuedOn','passportNumber','passportIssuedOn','occupation','officePhone',
    'officeAddress','districtWorkplace','licenceNumber','licenceIssuedOn','licenceClasses','signed','termsAccepted','signedOn',
    'packageId','hasLicence','otherDistrict','discountRequested','requiresGs','requiresServiceLetter','locationLat','locationLng',
  ]), z.string().max(1000)),
}).strict();
type RegistrationDraft = z.infer<typeof registrationDraftSchema>;
export const directoryFiltersSchema = z.object({
  before: registrationIdSchema.optional(), dmtQueue:dmtQueueSchema.optional(), search:z.string().trim().max(160).optional(),
  vehicleClass:z.string().trim().min(1).max(32).optional(), medium:z.enum(['en','si','ta']).optional(),
  card:z.enum(['issued','pending']).optional(), from:z.iso.date().optional(), to:z.iso.date().optional(),
}).strict().refine((value)=>!value.from || !value.to || value.from<=value.to,'Choose a valid registration date range.');
type DirectoryFilters = z.infer<typeof directoryFiltersSchema>;


type DirectoryRow = RegistrationRow & { progressStage: number; paperwork: string; followUpOn: string | null; licenceIssuedOn: string | null; missingDocuments: number; updatedAt: string | null };

type RequestRow = RegistrationRow & { requestHash: string; createdBy: string };

const columns = `CAST(r.id AS CHAR) AS id, r.branch_id AS branchId, b.name AS branchName, r.full_name AS fullName, r.vehicle_classes AS vehicleClasses,
                 DATE_FORMAT(r.registered_on, '%Y-%m-%d') AS registeredOn,
                 DATE_FORMAT(r.card_issued_at, '%Y-%m-%dT%H:%i:%sZ') AS cardIssuedAt, JSON_EXTRACT(r.application, '$.pricing') AS pricing`;
const from = 'FROM learner_registrations r JOIN branches b ON b.id = r.branch_id';

function summary(row: RegistrationRow) {
  return {
    id: row.id,
    reference: `RS-${row.id.padStart(6, '0')}`,
    fullName: row.fullName,
    branchName: row.branchName,
    branchId: row.branchId,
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

  async draft(branchId: string, staffId: string) {
    const [[row]] = await this.connections.mysql.execute<(RowDataPacket & { draft: RegistrationDraft })[]>(
      'SELECT draft FROM learner_registration_drafts WHERE branch_id=? AND staff_id=?', [branchId, staffId]);
    return row?.draft ?? null;
  }

  async saveDraft(branchId: string, staffId: string, draft: RegistrationDraft | null) {
    if (draft) {
      await this.connections.mysql.execute(
        `INSERT INTO learner_registration_drafts (branch_id,staff_id,request_id,draft,updated_at)
         VALUES (?,?,?,?,UTC_TIMESTAMP()) AS incoming ON DUPLICATE KEY UPDATE
         request_id=incoming.request_id,draft=incoming.draft,updated_at=incoming.updated_at`,
        [branchId, staffId, draft.requestId, JSON.stringify(draft)]);
    } else {
      await this.connections.mysql.execute('DELETE FROM learner_registration_drafts WHERE branch_id=? AND staff_id=?',[branchId,staffId]);
    }
    return { saved: Boolean(draft) };
  }

  async recent(branchId: string | null, before?: string, includeDmt = false, queue: z.infer<typeof dmtQueueSchema> = 'all', filters:DirectoryFilters = {}) {
    const {search,vehicleClass,medium,card,from:fromDate,to}=filters;
    const registrationNumber = search?.match(/^(?:RS-)?0*([1-9]\d{0,19})$/i)?.[1] ?? '';
    const [rows] = await this.connections.mysql.execute<DirectoryRow[]>(
      `SELECT * FROM (
       SELECT ${columns}${includeDmt ? `, COALESCE(c.paperwork,'Preparing') AS paperwork,
        DATE_FORMAT(GREATEST(COALESCE(c.updated_at,r.created_at), COALESCE(d.recorded_at,r.created_at)),'%Y-%m-%dT%H:%i:%sZ') AS updatedAt,
        COALESCE(JSON_UNQUOTE(JSON_EXTRACT(d.details,'$.practical[last].result'))='Passed',0) AS practicalPassed,
        JSON_SEARCH(d.details,'one','Scheduled',NULL,'$.written[*].result','$.practical[*].result') IS NOT NULL AS hasScheduled,
        EXISTS (SELECT 1 FROM JSON_TABLE(JSON_MERGE_PRESERVE(COALESCE(JSON_EXTRACT(d.details,'$.written'),JSON_ARRAY()),COALESCE(JSON_EXTRACT(d.details,'$.practical'),JSON_ARRAY())),
          '$[*]' COLUMNS(examDate DATE PATH '$.date', result VARCHAR(20) PATH '$.result')) exam
          WHERE exam.result='Scheduled' AND exam.examDate<=DATE(UTC_TIMESTAMP()+INTERVAL 330 MINUTE)) AS needsResult,
        DATE_FORMAT(c.follow_up_on,'%Y-%m-%d') AS followUpOn, DATE_FORMAT(c.licence_issued_on,'%Y-%m-%d') AS licenceIssuedOn,
        5 + IF(JSON_EXTRACT(r.application,'$.hasLicence') = TRUE,1,0)
          + IF(JSON_EXTRACT(r.application,'$.requiresGs') = TRUE,1,0)
          + IF(JSON_EXTRACT(r.application,'$.requiresServiceLetter') = TRUE,1,0)
          - (SELECT COUNT(*) FROM learner_document_checklist ck WHERE ck.registration_id=r.id
             AND (ck.document_type <> 'licence_copy' OR JSON_EXTRACT(r.application,'$.hasLicence') = TRUE)
             AND (ck.document_type <> 'gs_certificate' OR JSON_EXTRACT(r.application,'$.requiresGs') = TRUE)
             AND (ck.document_type <> 'service_letter' OR JSON_EXTRACT(r.application,'$.requiresServiceLetter') = TRUE)
             AND EXISTS (SELECT 1 FROM learner_document_evidence ev
               WHERE ev.registration_id=ck.registration_id AND ev.document_type=ck.document_type))
          - EXISTS (SELECT 1 FROM learner_signed_applications sa WHERE sa.registration_id=r.id) AS missingDocuments` : ''},
        CASE
          WHEN c.licence_issued_on IS NOT NULL THEN 4
          WHEN JSON_UNQUOTE(JSON_EXTRACT(d.details,'$.practical[last].result'))='Passed'
            AND JSON_UNQUOTE(JSON_EXTRACT(d.details,'$.practical[last].date'))<=DATE(UTC_TIMESTAMP()+INTERVAL 330 MINUTE) THEN 3
          WHEN EXISTS (SELECT 1 FROM JSON_TABLE(COALESCE(JSON_EXTRACT(d.details,'$.written'),JSON_ARRAY()),
            '$[*]' COLUMNS(examDate DATE PATH '$.date', result VARCHAR(20) PATH '$.result')) written
            WHERE written.result='Passed' AND written.examDate<=DATE(UTC_TIMESTAMP()+INTERVAL 330 MINUTE)) THEN 2
          ELSE 1
        END AS progressStage,
        r.id AS registrationKey
       ${from}
       LEFT JOIN learner_dmt_cases c ON c.registration_id=r.id
       LEFT JOIN learner_dmt_revisions d ON d.registration_id=r.id AND d.revision=(SELECT MAX(x.revision) FROM learner_dmt_revisions x WHERE x.registration_id=r.id)
       WHERE (? IS NULL OR r.branch_id = ?)
         ${before ? 'AND r.id < CAST(? AS UNSIGNED)' : ''}
         ${search ? `AND (LOCATE(?,r.full_name)>0 OR CAST(r.id AS CHAR)=? OR LOCATE(?,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.personalPhone')),''))>0
           OR LOCATE(?,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.nic')),''))>0 OR LOCATE(?,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.initialsName')),''))>0)` : ''}
         ${vehicleClass ? `AND (JSON_SEARCH(r.application,'one',?,NULL,'$.pricing.lessons[*].code') IS NOT NULL OR FIND_IN_SET(REPLACE(?, ' ', ''),REPLACE(REPLACE(REPLACE(REPLACE(r.vehicle_classes,' ',''),'+',','),';',','),'/',','))>0)` : ''}
         ${medium ? "AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.theoryMedium')),'en')=?" : ''}
         ${card ? `AND r.card_issued_at IS ${card === 'issued' ? 'NOT ' : ''}NULL` : ''}
         ${fromDate ? 'AND r.registered_on>=?' : ''} ${to ? 'AND r.registered_on<=?' : ''}
       ) directory WHERE TRUE ${queueConditions[queue]} ORDER BY registrationKey DESC LIMIT 51`,
      [branchId,branchId,...(before?[before]:[]),...(search?[search,registrationNumber,search,search,search]:[]),...(vehicleClass?[vehicleClass,vehicleClass]:[]),...(medium?[medium]:[]),...(fromDate?[fromDate]:[]),...(to?[to]:[])],
    );
    const items = rows.slice(0, 50).map((row) => ({
      ...summary(row),
      progressStage: Number(row.progressStage),
      ...(includeDmt && { dmt: { paperwork: row.paperwork, followUpOn: row.followUpOn,
        licenceIssuedOn: row.licenceIssuedOn, updatedAt: row.updatedAt, missingDocuments: Number(row.missingDocuments) } }),
    }));
    return { items, nextBefore: rows.length > 50 ? items.at(-1)?.id : undefined };
  }

  async create(branchId: string, staffId: string, input: RegistrationInput) {
    const { requestId, enquiryId, fullName, registeredOn, vehicleClasses, packageId, packageRevision, discountRequested, marketingLocation, ...application } = input;
    const requestHash = createHash('sha256').update(JSON.stringify([branchId, input])).digest('hex');
    const existing = await this.findRequest(branchId, requestId, staffId, requestHash);
    if (existing) return existing;

    const pricing = packageId && packageRevision ? await this.pricing.quote(packageId, packageRevision, discountRequested === true,branchId) : null;
    const classCodes = pricing ? pricing.lessons.map(({ code }) => code).join(' + ') : vehicleClasses;
    if (!classCodes) throw new BadRequestException('Select vehicle classes');
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      if (enquiryId) {
        const [[enquiry]] = await db.execute<RowDataPacket[]>(
          'SELECT registration_id AS registration FROM learner_enquiries WHERE id=? AND branch_id=? FOR UPDATE', [enquiryId, branchId]);
        if (!enquiry) throw new NotFoundException('Enquiry not found at this branch.');
        if (enquiry.registration) {
          const retry = await this.findRequest(branchId, requestId, staffId, requestHash, db);
          if (!retry || String(enquiry.registration) !== retry.id) throw new ConflictException('This enquiry already has a registration.');
          await db.commit();
          return retry;
        }
      }
      await db.execute(
        `INSERT INTO learner_registrations
         (branch_id, request_id, request_hash, registered_on, full_name, vehicle_classes, application, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())
         ON DUPLICATE KEY UPDATE request_id = learner_registrations.request_id`,
        [branchId, requestId, requestHash, registeredOn, fullName, classCodes, JSON.stringify({ ...application, pricing }), staffId],
      );
      const registered = await this.findRequest(branchId, requestId, staffId, requestHash, db);
      if (!registered) throw new ConflictException('This submission has already been used. Start a new application.');
      if (marketingLocation) await db.execute(
        `INSERT INTO learner_marketing_locations (registration_id,latitude,longitude,confirmed_by,confirmed_at)
         VALUES (?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE registration_id=learner_marketing_locations.registration_id`,
        [registered.id, marketingLocation.lat, marketingLocation.lng, staffId],
      );

      if (enquiryId) {
        await db.execute('UPDATE learner_enquiries SET registration_id=? WHERE id=?', [registered.id, enquiryId]);
        await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,'enquiry.registered',?,UTC_TIMESTAMP())", [staffId, enquiryId]);
      }
      await db.execute('DELETE FROM learner_registration_drafts WHERE branch_id=? AND staff_id=? AND request_id=?',[branchId,staffId,requestId]);
      await learnerNotice(db, registered.id, 'registration', `registration:${registered.id}`,
        registrationWelcome(registered.reference));
      await db.commit();
      return registered;
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  private async findRequest(branchId: string, requestId: string, staffId: string, requestHash: string, db: PoolConnection | Connections['mysql'] = this.connections.mysql) {
    const [rows] = await db.execute<RequestRow[]>(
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

  async cardPayments(id:string) {
    const [rows]=await this.connections.mysql.execute<(RowDataPacket & {amount:number})[]>(
      'SELECT amount_cents AS amount FROM learner_payments WHERE registration_id=? ORDER BY receipt_number LIMIT 4',[id]);
    return rows.map(row=>Number(row.amount));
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
