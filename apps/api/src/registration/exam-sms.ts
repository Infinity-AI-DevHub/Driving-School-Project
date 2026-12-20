import { BadRequestException, HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { config } from '../infrastructure/config';
import { Connections } from '../infrastructure/connections';
import { SmsService } from '../messaging/messaging.module';
import { sriLankanMobile } from '../messaging/textlk';
import { examScheduled, learnerMessage } from '../messaging/sms-templates';
import type { DmtDetails } from './dmt-contracts';
import { DmtRepository } from './dmt-repository';

const examTypes = ['written', 'practical', 'retest'] as const;
export const examSmsSchema = z.object({ examType: z.enum(examTypes), date: z.iso.date() }).strict();

type ExamNotice = z.infer<typeof examSmsSchema>;
type DispatchStatus = 'sending' | 'accepted' | 'rejected' | 'unknown';
type DispatchRow = RowDataPacket & { status: DispatchStatus };
type PhoneRow = RowDataPacket & { telephone: string | null; medium: string | null };

const sriLankaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', dateStyle: 'short' });
const sriLankaHour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', hour: 'numeric', hourCycle: 'h23' });

function scheduled(details: DmtDetails, { examType, date }: ExamNotice) {
  return examType === 'retest' ? details.retestOn === date :
    details[examType].some((attempt) => attempt.date === date && attempt.result === 'Scheduled');
}

type DueReminder = RowDataPacket & ExamNotice & { id: string; branch: string; telephone: string; medium: string | null };

@Injectable()
export class ExamSms implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExamSms.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly sms: SmsService, private readonly dmt: DmtRepository, private readonly connections: Connections) {}

  get enabled() {
    return this.sms.enabled;
  }

  async send(branchId: string, id: string, staffId: string, { examType, date }: ExamNotice) {
    const gateway = this.sms.getGateway();
    const { details } = await this.dmt.get(branchId, id);
    if (!scheduled(details, { examType, date }) || date < sriLankaDate.format(new Date())) {
      throw new BadRequestException('Choose a saved exam or retest scheduled for today or later');
    }

    const [registrations] = await this.connections.mysql.execute<PhoneRow[]>(
      `SELECT JSON_UNQUOTE(JSON_EXTRACT(application, '$.personalPhone')) AS telephone,
       JSON_UNQUOTE(JSON_EXTRACT(application, '$.theoryMedium')) AS medium
       FROM learner_registrations WHERE branch_id = ? AND id = CAST(? AS UNSIGNED)`, [branchId, id],
    );
    if (!registrations.length) throw new NotFoundException('Registration not found');
    const recipient = sriLankanMobile(registrations[0].telephone ?? '');
    if (!recipient) throw new BadRequestException('The learner needs a valid Sri Lankan mobile number for SMS');

    let permitted: boolean;
    try {
      const count = await this.connections.publisher.withCommandOptions({ abortSignal: AbortSignal.timeout(2000) }).eval(
        `local count = redis.call('INCR', KEYS[1])
         if count == 1 then redis.call('EXPIRE', KEYS[1], 60) end
         return count`,
        { keys: [`ruwansiri:exam-sms:${staffId}`] },
      );
      permitted = typeof count === 'number' && count <= 12;
    } catch {
      throw new ServiceUnavailableException('SMS sending is temporarily unavailable');
    }
    if (!permitted) throw new HttpException('Too many SMS requests. Try again in a minute.', 429);

    const key = [id, examType, date];
    try {
      await this.connections.mysql.execute(
        `INSERT INTO learner_sms_dispatches (registration_id, exam_type, exam_date, requested_by, requested_at, status)
         VALUES (CAST(? AS UNSIGNED), ?, ?, ?, UTC_TIMESTAMP(), 'sending')`, [...key, staffId],
      );
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== 'ER_DUP_ENTRY') throw error;
      const [rows] = await this.connections.mysql.execute<DispatchRow[]>(
        `SELECT CASE WHEN status = 'sending' AND requested_at < UTC_TIMESTAMP() - INTERVAL 1 MINUTE
                  THEN 'unknown' ELSE status END AS status FROM learner_sms_dispatches
         WHERE registration_id = CAST(? AS UNSIGNED) AND exam_type = ? AND exam_date = ?`, key,
      );
      return { status: rows[0]?.status ?? 'unknown' };
    }

    return this.deliver(gateway, recipient, id, { examType, date }, registrations[0].medium);
  }

  get automaticEnabled() {
    return this.enabled && (config.DMT_AUTO_REMINDERS === 'true' || config.SMS_AUTOMATION_ENABLED === 'true');
  }

  onModuleInit() {
    if (!this.automaticEnabled) return;
    this.timer = setInterval(() => void this.remind(), 60_000).unref();
    void this.remind();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async remind() {
    const now = new Date();
    if (this.running || Number(sriLankaHour.format(now)) < 9) return;
    this.running = true;
    try {
      const date = sriLankaDate.format(new Date(now.getTime() + 86_400_000));
      const [due] = await this.connections.mysql.execute<DueReminder[]>(
        `WITH latest AS (
           SELECT r.id, r.branch_id AS branch, JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.personalPhone')) AS telephone, JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.theoryMedium')) AS medium, d.details
           FROM learner_dmt_revisions d JOIN learner_registrations r ON r.id=d.registration_id
           WHERE d.revision=(SELECT MAX(revision) FROM learner_dmt_revisions WHERE registration_id=d.registration_id)
         ), notices AS (
           SELECT l.id,l.branch,l.telephone,l.medium, t.examType
           FROM latest l CROSS JOIN (
             SELECT 'written' AS examType UNION ALL SELECT 'practical' UNION ALL SELECT 'retest'
           ) t
           WHERE (t.examType = 'retest' AND JSON_UNQUOTE(JSON_EXTRACT(l.details,'$.retestOn')) = ?)
             OR (t.examType <> 'retest' AND JSON_CONTAINS(
               JSON_EXTRACT(l.details,CONCAT('$.',t.examType)), JSON_OBJECT('date',?,'result','Scheduled')
             ))
         )
         SELECT CAST(n.id AS CHAR) AS id,n.branch,n.telephone,n.medium,n.examType,? AS date
         FROM notices n
         WHERE TRIM(n.telephone) REGEXP '^\\+?[0-9 ()-]+$'
           AND REGEXP_REPLACE(TRIM(n.telephone), '[ ()+-]', '') REGEXP '^(0|94|0094)?7[0-9]{8}$'
           AND (n.examType='retest' OR NOT EXISTS (
             SELECT 1 FROM latest l WHERE l.id=n.id AND JSON_UNQUOTE(JSON_EXTRACT(l.details,'$.retestOn'))=?
           ))
           AND NOT EXISTS (SELECT 1 FROM learner_dmt_notification_preferences p WHERE p.registration_id=n.id AND p.exam_type=n.examType AND p.exam_date=? AND NOT p.enabled)
           AND NOT EXISTS (
             SELECT 1 FROM learner_sms_dispatches s WHERE s.registration_id=n.id AND s.exam_date=? AND
               (s.exam_type=n.examType OR n.examType='retest')
           )
         ORDER BY n.id,n.examType LIMIT 40`, [date, date, date, date, date, date],
      );
      for (const notice of due) {
        if (date !== sriLankaDate.format(new Date(Date.now() + 86_400_000))) break;
        const recipient = sriLankanMobile(notice.telephone);
        if (recipient && await this.claimReminder(notice)) {
          await this.deliver(this.sms.getGateway(), recipient, notice.id, notice, notice.medium);
        }
      }
    } catch {
      this.logger.error('Could not process DMT reminder batch');
    } finally {
      this.running = false;
    }
  }

  private async claimReminder(notice: DueReminder) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const { details } = await this.dmt.lockAndGet(db, notice.branch, notice.id);
      const [[preference]]=await db.execute<RowDataPacket[]>('SELECT enabled FROM learner_dmt_notification_preferences WHERE registration_id=? AND exam_type=? AND exam_date=?',[notice.id,notice.examType,notice.date]);
      if (preference && !preference.enabled || !scheduled(details, notice) || (notice.examType !== 'retest' && details.retestOn === notice.date)) {
        await db.rollback();
        return false;
      }
      await db.execute(
        `INSERT INTO learner_sms_dispatches (registration_id,exam_type,exam_date,requested_by,requested_at,status)
         VALUES (?,?,?,NULL,UTC_TIMESTAMP(),'sending')`, [notice.id, notice.examType, notice.date],
      );
      await db.commit();
      return true;
    } catch (error) {
      await db.rollback();
      if ((error as { code?: string } | null)?.code === 'ER_DUP_ENTRY') return false;
      throw error;
    } finally {
      db.release();
    }
  }

  private async deliver(gateway: ReturnType<SmsService['getGateway']>, recipient: string, id: string, { examType, date }: ExamNotice, medium: unknown) {
    const result = await gateway.send(recipient, learnerMessage(medium,examScheduled(examType,date,true)));
    await this.connections.mysql.execute(
      `UPDATE learner_sms_dispatches SET status = ?, provider_reference = ?, completed_at = UTC_TIMESTAMP()
       WHERE registration_id = CAST(? AS UNSIGNED) AND exam_type = ? AND exam_date = ?`,
      [result.status, result.status === 'accepted' ? result.providerReference : null, id, examType, date],
    );
    return { status: result.status };
  }
}
