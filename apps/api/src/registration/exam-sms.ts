import { BadRequestException, HttpException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { SmsService } from '../messaging/messaging.module';
import { sriLankanMobile } from '../messaging/textlk';
import { DmtRepository } from './dmt-repository';

const examTypes = ['written', 'practical', 'retest'] as const;
export const examSmsSchema = z.object({ examType: z.enum(examTypes), date: z.iso.date() }).strict();

type ExamNotice = z.infer<typeof examSmsSchema>;
type DispatchStatus = 'sending' | 'accepted' | 'rejected' | 'unknown';
type DispatchRow = RowDataPacket & { status: DispatchStatus };
type PhoneRow = RowDataPacket & { telephone: string | null };

const sriLankaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', dateStyle: 'short' });
const examLabel = { written: 'written test', practical: 'practical test', retest: 'retest' };

@Injectable()
export class ExamSms {
  constructor(private readonly sms: SmsService, private readonly dmt: DmtRepository, private readonly connections: Connections) {}

  get enabled() {
    return this.sms.enabled;
  }

  async send(branchId: string, id: string, staffId: string, { examType, date }: ExamNotice) {
    const gateway = this.sms.getGateway();
    const { details } = await this.dmt.get(branchId, id);
    const scheduled = examType === 'retest' ? details.retestOn === date :
      details[examType].some((attempt) => attempt.date === date && attempt.result === 'Scheduled');
    if (!scheduled || date < sriLankaDate.format(new Date())) {
      throw new BadRequestException('Choose a saved exam or retest scheduled for today or later');
    }

    const [registrations] = await this.connections.mysql.execute<PhoneRow[]>(
      `SELECT JSON_UNQUOTE(JSON_EXTRACT(application, '$.personalPhone')) AS telephone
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

    const result = await gateway.send(recipient, `Ruwansiri Driving School: Your DMT ${examLabel[examType]} is scheduled for ${date}. Contact your branch for details.`);
    await this.connections.mysql.execute(
      `UPDATE learner_sms_dispatches SET status = ?, provider_reference = ?, completed_at = UTC_TIMESTAMP()
       WHERE registration_id = CAST(? AS UNSIGNED) AND exam_type = ? AND exam_date = ?`,
      [result.status, result.status === 'accepted' ? result.providerReference : null, ...key],
    );
    return { status: result.status };
  }
}
