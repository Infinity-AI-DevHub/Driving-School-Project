import { normalizedEvidence,recordDmtUpdate } from './dmt-updates';
import { learnerNotice } from '../messaging/learner-notices';
import { isDeepStrictEqual } from 'node:util';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import { emptyDmtDetails, type DmtDetails, type DmtUpdate } from './dmt-contracts';

type DmtRow = RowDataPacket & { revision: number; details: DmtDetails | null; recordedBy: string | null; recordedAt: string | null };

function view(row: DmtRow) {
  return { revision: row.revision, details: { ...emptyDmtDetails,...row.details }, recordedAt: row.recordedAt };
}

@Injectable()
export class DmtRepository {
  constructor(private readonly connections: Connections) {}

  async get(branchId: string, id: string) {
    return view(await this.latest(this.connections.mysql, branchId, id));
  }

  async save(branchId: string, id: string, actorId: string, update: DmtUpdate) {
    const images=await normalizedEvidence(update.evidence);
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const current = await this.lockAndGet(db, branchId, id);
      const isSame = isDeepStrictEqual({ ...emptyDmtDetails,...current.details }, update.details);
      if (current.revision !== update.revision) {
        if (current.revision === update.revision + 1 && current.recordedBy === actorId && isSame) {
          const [[logged]]=await db.execute<RowDataPacket[]>("SELECT id,notify_student AS notify FROM learner_dmt_updates WHERE registration_id=? AND kind='exam' AND revision=?",[id,current.revision]);
          if(logged){const [evidence]=await db.execute<(RowDataPacket&{jpeg:Buffer})[]>('SELECT jpeg FROM learner_dmt_update_evidence WHERE update_id=? ORDER BY page',[logged.id]);
            if(Boolean(logged.notify)!==(update.notifyStudent===true)||evidence.length!==images.length||evidence.some((item,index)=>!item.jpeg.equals(images[index]))) throw new ConflictException('The DMT record was updated with different evidence or notification settings.');
          }else if(images.length||update.notifyStudent) throw new ConflictException('Reload the latest DMT record before adding evidence or sending a notification.');
          await db.commit();
          return view(current);
        }
        throw new ConflictException('This DMT record was updated. Load the latest version before saving.');
      }

      const changed=!isSame || images.length>0;
      if (changed) {
        await db.execute(
          `INSERT INTO learner_dmt_revisions (registration_id, revision, details, recorded_by, recorded_at)
           VALUES (CAST(? AS UNSIGNED), ?, ?, ?, UTC_TIMESTAMP())`,
          [id, current.revision + 1, JSON.stringify(update.details), actorId],
        );
        await recordDmtUpdate(db,{registration:id,kind:'exam',revision:current.revision+1,title:'DMT examination record',details:update.details,notify:update.notifyStudent===true,actor:actorId,images});
        const previous = { ...emptyDmtDetails,...current.details };
        const revision = current.revision + 1;
        const today = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Colombo', dateStyle:'short' }).format(new Date());
        for (const type of ['written','practical'] as const) {
          const label = type === 'written' ? 'written exam' : 'practical driving test';
          for (const item of update.details[type]) {
            const old = previous[type].find((entry) => entry.date === item.date);
            if (isDeepStrictEqual(old,item)) continue;
            if (item.result==='Scheduled') await db.execute(`INSERT INTO learner_dmt_notification_preferences(registration_id,exam_type,exam_date,enabled) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled)`,[id,type,item.date,update.notifyStudent===true]);
            if (!update.notifyStudent) continue;
            const key = `exam-update:${id}:${type}:${item.date}:${revision}`;
            const marks = item.marks === undefined ? '' : ` Recorded marks: ${item.marks}.`;
            let message: string;
            if (item.result === 'Passed') message = `Congratulations! You passed your DMT ${label} on ${item.date}.${marks} We are proud of your progress. Contact your branch for the next steps.`;
            else if (item.result === 'Failed') message = `Your DMT ${label} result for ${item.date} is unsuccessful.${marks} Keep going! We are here to help you prepare for your next attempt.`;
            else if (item.result === 'Scheduled' && item.date >= today) message = `Your DMT ${label} is scheduled for ${item.date}. Please contact your branch for reporting details. Good luck!`;
            else if (item.result === 'Cancelled' || item.result === 'Absent') message = `Your DMT ${label} on ${item.date} is marked ${item.result.toLowerCase()}. Please contact your branch for next steps.`;
            else continue;
            await learnerNotice(db,id,'exam_result',key,message);
          }
          for (const old of previous[type]) {
            if (update.notifyStudent && old.result === 'Scheduled' && old.date >= today && !update.details[type].some((item) => item.date === old.date)) {
              await learnerNotice(db,id,'exam_result',`exam-removed:${id}:${type}:${old.date}:${revision}`,
                `Your previously scheduled DMT ${label} on ${old.date} is no longer scheduled. Check with your branch for the latest details.`);
            }
          }
        }
        if (update.details.retestOn !== previous.retestOn && update.details.retestOn) await db.execute(`INSERT INTO learner_dmt_notification_preferences(registration_id,exam_type,exam_date,enabled) VALUES (?,'retest',?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled)`,[id,update.details.retestOn,update.notifyStudent===true]);
        if (update.notifyStudent && update.details.retestOn !== previous.retestOn) {
          if (update.details.retestOn && update.details.retestOn >= today) await learnerNotice(db,id,'exam_result',`retest-update:${id}:${revision}`,
            `Your DMT retest is scheduled for ${update.details.retestOn}. Contact your branch for reporting details. We wish you success!`);
          else if (previous.retestOn && previous.retestOn >= today) await learnerNotice(db,id,'exam_result',`retest-update:${id}:${revision}`,
            `Your previously scheduled retest on ${previous.retestOn} is no longer scheduled. Contact your branch for updated details.`);
        }
        if (update.notifyStudent && update.details.reference !== previous.reference) await learnerNotice(db,id,'dmt_reference',`dmt-reference:${id}:${revision}`,'Your DMT reference record has been updated. Contact your branch for details.');
        if (update.notifyStudent && update.details.permitReceivedOn && update.details.permitReceivedOn !== previous.permitReceivedOn) {
          await learnerNotice(db,id,'permit_update',`permit-update:${id}:${revision}`,'Your learner permit record has been updated. Contact your branch for the next steps.');
        }
      }
      const saved = !changed ? current : await this.latest(db, branchId, id);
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
    return { ...current, details: { ...emptyDmtDetails,...current.details } };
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
