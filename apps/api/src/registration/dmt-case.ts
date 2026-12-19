import { dmtEvidenceSchema,normalizedEvidence,recordDmtUpdate } from './dmt-updates';
import { learnerNotice } from '../messaging/learner-notices';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { DmtRepository } from './dmt-repository';
import { FrontDeskRecords } from './front-desk';

export const dmtCaseSchema = z.object({
  revision: z.number().int().min(0).max(4294967294),
  notifyStudent:z.boolean().optional(),
  evidence:dmtEvidenceSchema,
  paperwork: z.enum(['Preparing', 'Submitted', 'Accepted']),
  followUpOn: z.iso.date().nullable(),
  followUpNote: z.string().trim().max(500),
  licenceNumber: z.string().trim().min(1).max(64).nullable(),
  licenceIssuedOn: z.iso.date().nullable(),
}).strict().refine((value) => Boolean(value.licenceNumber) === Boolean(value.licenceIssuedOn),
  'Enter both the licence number and issue date.');

type CaseInput = z.infer<typeof dmtCaseSchema>;
const emptyCase: CaseInput = {
  revision: 0, paperwork: 'Preparing', followUpOn: null, followUpNote: '', licenceNumber: null, licenceIssuedOn: null,
};

@Injectable()
export class DmtCases {
  constructor(private readonly connections: Connections, private readonly dmt: DmtRepository, private readonly desk: FrontDeskRecords) {}

  async get(branch: string, id: string) {
    const [documents, workflow, [dispatches]] = await Promise.all([
      this.desk.documents(branch, id), this.workflow(this.connections.mysql, id),
      this.connections.mysql.execute<RowDataPacket[]>(
        `SELECT s.exam_type AS examType, DATE_FORMAT(s.exam_date,'%Y-%m-%d') AS date,
           CASE WHEN s.status='sending' AND s.requested_at < UTC_TIMESTAMP() - INTERVAL 1 MINUTE THEN 'unknown' ELSE s.status END AS status,
           s.requested_by IS NULL AS automatic
         FROM learner_sms_dispatches s JOIN learner_registrations r ON r.id=s.registration_id
         WHERE r.branch_id=? AND r.id=? ORDER BY s.exam_date DESC, s.exam_type`, [branch, id]),
    ]);
    return { workflow, checklist: documents.checklist, signedPages: documents.pages,
      hasLicence: documents.hasLicence, requiredDocuments:documents.requiredDocuments, evidence:documents.evidence, dispatches };
  }

  async save(branch: string, id: string, actor: string, input: CaseInput) {
    const images=await normalizedEvidence(input.evidence);
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const record = await this.dmt.lockAndGet(db, branch, id);
      const current = await this.workflow(db, id);
      if (current.revision !== input.revision) throw new ConflictException('This case changed. Reopen it before saving.');
      if (input.licenceIssuedOn) {
        const latest = record.details.practical.filter(({ result }) => result !== 'Scheduled' && result !== 'Cancelled').at(-1);
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', dateStyle: 'short' }).format(new Date());
        if (input.paperwork !== 'Accepted' || latest?.result !== 'Passed' || input.licenceIssuedOn < latest.date || input.licenceIssuedOn > today) {
          throw new BadRequestException('Licence issuance requires accepted paperwork and a recorded practical pass on or before the issue date.');
        }
      }
      await db.execute(
        `INSERT INTO learner_dmt_cases (registration_id,revision,paperwork,follow_up_on,follow_up_note,licence_number,licence_issued_on,updated_by,updated_at)
         VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP())
         ON DUPLICATE KEY UPDATE revision=revision+1,paperwork=?,follow_up_on=?,follow_up_note=?,licence_number=?,licence_issued_on=?,
           updated_by=?,updated_at=UTC_TIMESTAMP()`,
        [id, 1, ...this.fields(input), actor, ...this.fields(input), actor],
      );
      await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,'dmt.case.updated',?,UTC_TIMESTAMP())", [actor, id]);
      const snapshot={revision:current.revision+1,paperwork:input.paperwork,followUpOn:input.followUpOn,followUpNote:input.followUpNote,licenceNumber:input.licenceNumber,licenceIssuedOn:input.licenceIssuedOn};
      await recordDmtUpdate(db,{registration:id,kind:'case',revision:current.revision+1,title:'DMT case tracking',details:snapshot,notify:input.notifyStudent===true,actor,images});
      if (input.notifyStudent && input.paperwork !== current.paperwork && input.paperwork !== 'Preparing') {
        await learnerNotice(db,id,'paperwork_update',`paperwork:${id}:${current.revision+1}`,
          `Your DMT paperwork is ${input.paperwork.toLowerCase()}. Stay tuned for further updates.`);
      }
      if (input.notifyStudent && input.licenceIssuedOn && !current.licenceIssuedOn) {
        await learnerNotice(db,id,'licence_issued',`licence-issued:${id}`,
          'Your driving licence issuance was recorded. Contact your branch for the next steps.');
      }
      if(input.notifyStudent && input.paperwork===current.paperwork && input.licenceIssuedOn===current.licenceIssuedOn) await learnerNotice(db,id,'paperwork_update',`case-update:${id}:${current.revision+1}`,'Your DMT case has been updated. Please contact your branch for further details.');
      const saved = await this.workflow(db, id);
      await db.commit();
      return saved;
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  private fields(input: CaseInput) {
    return [input.paperwork, input.followUpOn, input.followUpNote, input.licenceNumber, input.licenceIssuedOn];
  }

  private async workflow(db: Pick<PoolConnection, 'execute'>, id: string) {
    const [[row]] = await db.execute<(RowDataPacket & CaseInput)[]>(
      `SELECT revision,paperwork,DATE_FORMAT(follow_up_on,'%Y-%m-%d') AS followUpOn,follow_up_note AS followUpNote,
         licence_number AS licenceNumber,DATE_FORMAT(licence_issued_on,'%Y-%m-%d') AS licenceIssuedOn
       FROM learner_dmt_cases WHERE registration_id=?`, [id]);
    return row ?? emptyCase;
  }
}
