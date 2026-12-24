import { normalizedEvidence,recordDmtUpdate } from './dmt-updates';
import { learnerNotice } from '../messaging/learner-notices';
import { examResult, examScheduled, examRemoved, dmtReference, permitUpdate, type LocalizedSms } from '../messaging/sms-templates';
import { isDeepStrictEqual } from 'node:util';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import { certificateWindow, emptyDmtDetails, type DmtDetails, type DmtUpdate } from './dmt-contracts';

type DmtRow = RowDataPacket & { vehicleClasses:string; revision: number; details: DmtDetails | null; recordedBy: string | null; recordedAt: string | null };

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
      const previous = { ...emptyDmtDetails,...current.details };
      const details = { ...previous,...update.details };
      const isSame = isDeepStrictEqual(previous, details);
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

      const day = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',dateStyle:'short'}).format(new Date());
      const hasPass = details.written.some(attempt => attempt.result==='Passed' && attempt.date<=day);
      if (!hasPass && (['permitNumber','mtNumber','dsrNumber','permitReceivedOn','mtReceivedOn','dsrReceivedOn'] as const).some(key=>details[key] && details[key]!==previous[key])) {
        throw new BadRequestException('Record a written test pass before entering L permit, MT or DSR details.');
      }
      const classCodes=current.vehicleClasses.split(/[+,;/]/).map(code=>code.trim().toUpperCase());
      const certificateFields=['certificateNumber','busCertificateNumber','primeMoverCertificateNumber','certificateReceivedOn','busCertificateReceivedOn','primeMoverCertificateReceivedOn'] as const;
      for(const [field,code] of [['busCertificateNumber','D'],['busCertificateReceivedOn','D'],['primeMoverCertificateNumber','CE'],['primeMoverCertificateReceivedOn','CE']] as const){
        if(details[field] && details[field]!==previous[field] && !classCodes.includes(code)) throw new BadRequestException(`The learner is not registered for class ${code}.`);
      }
      if (certificateFields.some(key=>details[key] && details[key]!==previous[key]) && !certificateWindow(details.practical,day)) {
        throw new BadRequestException('Enter the certificate number within seven days before the practical trial or after it.');
      }

      const receiptDates=['permitReceivedOn','mtReceivedOn','dsrReceivedOn','certificateReceivedOn','busCertificateReceivedOn','primeMoverCertificateReceivedOn'] as const;
      if(receiptDates.some(key=>details[key] && details[key]!==previous[key] && details[key]>day)) throw new BadRequestException('A document receipt date cannot be in the future.');

      const changed=!isSame || images.length>0;
      if (changed) {
        await db.execute(
          `INSERT INTO learner_dmt_revisions (registration_id, revision, details, recorded_by, recorded_at)
           VALUES (CAST(? AS UNSIGNED), ?, ?, ?, UTC_TIMESTAMP())`,
          [id, current.revision + 1, JSON.stringify(details), actorId],
        );
        await recordDmtUpdate(db,{registration:id,kind:'exam',revision:current.revision+1,title:'DMT examination record',details,notify:update.notifyStudent===true,actor:actorId,images});
        const revision = current.revision + 1;
        const today = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Colombo', dateStyle:'short' }).format(new Date());
        for (const type of ['written','practical'] as const) {
          for (const item of details[type]) {
            const old = previous[type].find((entry) => entry.date === item.date);
            if (isDeepStrictEqual(old,item)) continue;
            if (item.result==='Scheduled') await db.execute(`INSERT INTO learner_dmt_notification_preferences(registration_id,exam_type,exam_date,enabled) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled)`,[id,type,item.date,update.notifyStudent===true]);
            if (!update.notifyStudent) continue;
            const key = `exam-update:${id}:${type}:${item.date}:${revision}`;
            let message: LocalizedSms;
            if (item.result === 'Scheduled' && item.date >= today) message = examScheduled(type,item.date);
            else if (item.result !== 'Scheduled') message = examResult(type,item.date,item.result,item.marks);
            else continue;
            await learnerNotice(db,id,'exam_result',key,message);
          }
          for (const old of previous[type]) {
            if (update.notifyStudent && old.result === 'Scheduled' && old.date >= today && !details[type].some((item) => item.date === old.date)) {
              await learnerNotice(db,id,'exam_result',`exam-removed:${id}:${type}:${old.date}:${revision}`,
                examRemoved(type,old.date));
            }
          }
        }
        if (details.retestOn !== previous.retestOn && details.retestOn) await db.execute(`INSERT INTO learner_dmt_notification_preferences(registration_id,exam_type,exam_date,enabled) VALUES (?,'retest',?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled)`,[id,details.retestOn,update.notifyStudent===true]);
        if (update.notifyStudent && details.retestOn !== previous.retestOn) {
          if (details.retestOn && details.retestOn >= today) await learnerNotice(db,id,'exam_result',`retest-update:${id}:${revision}`,
            examScheduled('retest',details.retestOn));
          else if (previous.retestOn && previous.retestOn >= today) await learnerNotice(db,id,'exam_result',`retest-update:${id}:${revision}`,
            examRemoved('retest',previous.retestOn));
        }
        if (update.notifyStudent && (['reference','dsrNumber','mtNumber','permitNumber','certificateNumber','busCertificateNumber','primeMoverCertificateNumber'] as const).some(key => details[key] !== previous[key])) await learnerNotice(db,id,'dmt_reference',`dmt-reference:${id}:${revision}`,dmtReference);
        if (update.notifyStudent && details.permitReceivedOn && details.permitReceivedOn !== previous.permitReceivedOn) {
          await learnerNotice(db,id,'permit_update',`permit-update:${id}:${revision}`,permitUpdate);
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
      `SELECT COALESCE(d.revision, 0) AS revision, d.details,r.vehicle_classes AS vehicleClasses,
              d.recorded_by AS recordedBy, DATE_FORMAT(d.recorded_at, '%Y-%m-%dT%H:%i:%sZ') AS recordedAt
       FROM learner_registrations r
       LEFT JOIN learner_dmt_revisions d ON d.registration_id = r.id
       WHERE r.branch_id = ? AND r.id = CAST(? AS UNSIGNED)
       ORDER BY d.revision DESC LIMIT 1`,
      [branchId, id],
    );
    const row = rows[0];
    if (!row) throw new NotFoundException('Registration not found');
    return { ...row, revision:Number(row.revision), details: typeof row.details === 'string' ? JSON.parse(row.details) as DmtDetails : row.details };
  }
}
