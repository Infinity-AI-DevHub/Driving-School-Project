import { learnerNotice } from '../messaging/learner-notices';
import { isDeepStrictEqual } from 'node:util';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import { emptyDmtDetails, type DmtDetails, type DmtUpdate } from './dmt-contracts';

type DmtRow = RowDataPacket & { revision: number; details: DmtDetails | null; recordedBy: string | null; recordedAt: string | null };

function view(row: DmtRow) {
  return { revision: row.revision, details: row.details ?? emptyDmtDetails, recordedAt: row.recordedAt };
}

@Injectable()
export class DmtRepository {
  constructor(private readonly connections: Connections) {}

  async get(branchId: string, id: string) {
    return view(await this.latest(this.connections.mysql, branchId, id));
  }

  async save(branchId: string, id: string, actorId: string, update: DmtUpdate) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const current = await this.lockAndGet(db, branchId, id);
      const isSame = isDeepStrictEqual(current.details ?? emptyDmtDetails, update.details);
      if (current.revision !== update.revision) {
        if (current.revision === update.revision + 1 && current.recordedBy === actorId && isSame) {
          await db.commit();
          return view(current);
        }
        throw new ConflictException('This DMT record was updated. Load the latest version before saving.');
      }

      if (!isSame) {
        await db.execute(
          `INSERT INTO learner_dmt_revisions (registration_id, revision, details, recorded_by, recorded_at)
           VALUES (CAST(? AS UNSIGNED), ?, ?, ?, UTC_TIMESTAMP())`,
          [id, current.revision + 1, JSON.stringify(update.details), actorId],
        );
        const previous = current.details ?? emptyDmtDetails;
        for (const type of ['written','practical'] as const) {
          if (update.details[type].some((item) => ['Passed','Failed','Absent'].includes(item.result) &&
            !previous[type].some((old) => old.date === item.date && old.result === item.result))) {
            await learnerNotice(db,id,'exam_result',`exam-result:${id}:${type}:${current.revision+1}`,
              `Your DMT ${type} exam record was updated. Check your student portal or contact your branch.`);
          }
        }
      }
      const saved = isSame ? current : await this.latest(db, branchId, id);
      await db.commit();
      return view(saved);
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  async lockAndGet(db: PoolConnection, branchId: string, id: string) {
    const [registrations] = await db.execute<RowDataPacket[]>(
      'SELECT id FROM learner_registrations WHERE branch_id = ? AND id = CAST(? AS UNSIGNED) FOR UPDATE', [branchId, id],
    );
    if (!registrations.length) throw new NotFoundException('Registration not found');
    const current = await this.latest(db, branchId, id);
    return { ...current, details: current.details ?? emptyDmtDetails };
  }

  private async latest(db: Pick<PoolConnection, 'execute'>, branchId: string, id: string) {
    const [rows] = await db.execute<DmtRow[]>(
      `SELECT COALESCE(d.revision, 0) AS revision, d.details,
              d.recorded_by AS recordedBy, DATE_FORMAT(d.recorded_at, '%Y-%m-%dT%H:%i:%sZ') AS recordedAt
       FROM learner_registrations r
       LEFT JOIN learner_dmt_revisions d ON d.registration_id = r.id
       WHERE r.branch_id = ? AND r.id = CAST(? AS UNSIGNED)
       ORDER BY d.revision DESC LIMIT 1`,
      [branchId, id],
    );
    const row = rows[0];
    if (!row) throw new NotFoundException('Registration not found');
    return row;
  }
}
