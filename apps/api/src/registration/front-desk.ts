import { CredentialsDelivery } from '../messaging/credentials-delivery';
import { SmsService } from '../messaging/messaging.module';
import { config } from '../infrastructure/config';
import { hashPassword } from '../auth/credentials';
import { sriLankanMobile } from '../messaging/textlk';
import { hasOverdueInstalment } from './payment-due';
import { learnerNotice, paymentConfirmation } from '../messaging/learner-notices';
import { paymentPlan, studentLogin } from '../messaging/sms-templates';
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, HttpCode, Injectable, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import sharp from 'sharp';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { registrationIdSchema } from './contracts';
import { documentType, requiredDocuments, type DocumentType } from './document-requirements';

const text = (max: number) => z.string().trim().min(1).max(max);
const enquiryInput = z.object({
  id: z.uuid(), fullName: text(160), mobile: z.string().trim().max(28).regex(/^(?=(?:\D*\d){7,15}\D*$)\+?[\d ()-]+$/),
  channel: z.enum(['Walk-in', 'Phone', 'Web', 'Other']), notes: z.string().trim().max(500),
}).strict();
const studentAccountInput = z.object({ password:z.string().min(6).max(128).refine((value) => value.trim().length >= 6 && !/[\r\n]/.test(value)), replaceTemporary:z.boolean().optional() }).strict();

const checklistInput = z.object({ type: documentType, received: z.boolean() }).strict();
const signedInput = z.object({
  page: z.number().int().min(1).max(12),
  jpeg: z.string().min(4).max(80_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).strict();
const evidenceInput = signedInput.extend({ type:documentType });
const paymentAmount = z.string().regex(/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/).refine((amount) => Number(amount) > 0);
function cents(value: string) {
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

const tenderFields = z.object({
  method: z.enum(['Cash', 'Card', 'Bank transfer']),
  amount: paymentAmount,
  cashReceived: paymentAmount.optional(),
  reference: z.string().trim().max(100),
}).strict();

function validTender({ method, reference, amount, cashReceived }: z.infer<typeof tenderFields>) {
  return method === 'Cash' ? cashReceived === undefined || cents(cashReceived) >= cents(amount) : Boolean(reference) && cashReceived === undefined;
}

const paymentIdentity = z.object({ id: z.uuid(), kind: z.enum(['Deposit', 'Instalment']) });
const paymentInput = z.union([
  paymentIdentity.extend(tenderFields.shape).strict().refine(validTender),
  paymentIdentity.extend({ splits: z.array(tenderFields.refine(validTender)).min(2).max(3) }).strict()
    .refine(({ splits }) => new Set(splits.map(({ method }) => method)).size === splits.length &&
      splits.every(({ method, cashReceived }) => method !== 'Cash' || cashReceived !== undefined)),
]);
const planInput = z.object({
  revision: z.number().int().min(0).max(4294967294),
  items: z.array(z.object({ dueOn: z.iso.date(), amount: paymentAmount }).strict()).min(1).max(12),
}).strict().refine(({ items }) => items.every(({ dueOn }, index) => index === 0 || dueOn > items[index - 1].dueOn));

type PlanItem = { dueOn: string; amount: number };
type PlanRow = RowDataPacket & { revision: number; baselinePaid: string | number; schedule: PlanItem[] };
const colomboDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Colombo' });

const cashierQuery = z.object({ search: z.string().trim().max(160).default(''), before: registrationIdSchema.optional(), overdue:z.literal('1').optional() }).strict();

const receiptFields = `CAST(p.receipt_number AS CHAR) AS receipt, p.kind, p.method, p.amount_cents AS amount,
  p.reference, p.cash_received_cents AS cashReceived, p.split_details AS splits, DATE_FORMAT(p.recorded_at,'%Y-%m-%dT%H:%i:%sZ') AS issuedAt, a.display_name AS cashier`;

@Injectable()
export class FrontDeskRecords {
  constructor(private readonly connections: Connections, private readonly sms: SmsService,private readonly credentials?:CredentialsDelivery) {}

  private async transaction<T>(work: (db: PoolConnection) => Promise<T>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const result = await work(db);
      await db.commit();
      return result;
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  private async learner(branch: string, id: string, db = this.connections.mysql as PoolConnection | Connections['mysql'], lock = false) {
    const [[row]] = await db.execute<(RowDataPacket & { name: string; hasLicence: number; requiresGs:number; requiresServiceLetter:number; fee: string | null; personalPhone: string | null; email:string|null; medium: string | null })[]>(`
      SELECT full_name AS name, JSON_UNQUOTE(JSON_EXTRACT(application,'$.hasLicence'))='true' AS hasLicence,
        COALESCE(JSON_EXTRACT(application,'$.requiresGs')=TRUE,0) AS requiresGs,
        COALESCE(JSON_EXTRACT(application,'$.requiresServiceLetter')=TRUE,0) AS requiresServiceLetter,
        JSON_UNQUOTE(JSON_EXTRACT(application,'$.personalPhone')) AS personalPhone,
        NULLIF(JSON_UNQUOTE(JSON_EXTRACT(application,'$.email')),'null') AS email,
        JSON_UNQUOTE(JSON_EXTRACT(application,'$.theoryMedium')) AS medium,
        JSON_UNQUOTE(JSON_EXTRACT(application,'$.pricing.total')) AS fee
      FROM learner_registrations WHERE id=? AND branch_id=? ${lock ? 'FOR UPDATE' : ''}`, [id, branch]);
    if (!row) throw new NotFoundException('Registration not found at this branch.');
    return row;
  }

  private audit(db: PoolConnection, actor: string, action: string, target: string) {
    return db.execute('INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,?,?,UTC_TIMESTAMP())', [actor, action, target]);
  }

  async enquiries(branch: string) {
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(`
      SELECT id,full_name AS fullName,mobile,channel,notes,CAST(registration_id AS CHAR) AS registrationId
      FROM learner_enquiries WHERE branch_id=? ORDER BY registration_id IS NOT NULL, created_at DESC,id DESC LIMIT 100`, [branch]);
    return rows;
  }

  createEnquiry(branch: string, actor: string, input: z.infer<typeof enquiryInput>) {
    return this.transaction(async (db) => {
      await db.execute(`INSERT INTO learner_enquiries (id,branch_id,full_name,mobile,channel,notes,created_by,created_at)
        VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE id=learner_enquiries.id`,
      [input.id, branch, input.fullName, input.mobile, input.channel, input.notes, actor]);
      const [[row]] = await db.execute<RowDataPacket[]>(
        'SELECT full_name AS fullName,mobile,channel,notes,created_by AS author FROM learner_enquiries WHERE id=? AND branch_id=?',
        [input.id, branch]);
      if (!row || row.author !== actor || row.fullName !== input.fullName || row.mobile !== input.mobile ||
        row.channel !== input.channel || row.notes !== input.notes) throw new ConflictException('This enquiry submission is already used.');
    });
  }

  async documents(branch: string, id: string) {
    const learner = await this.learner(branch, id);
    return this.documentStatus(id, learner);
  }

  private async documentStatus(id: string, learner: { hasLicence:number; requiresGs:number; requiresServiceLetter:number }) {
    const db = this.connections.mysql;
    const [[checklist], [pages], [evidence]] = await Promise.all([
      db.execute<RowDataPacket[]>('SELECT document_type AS type FROM learner_document_checklist WHERE registration_id=?', [id]),
      db.execute<RowDataPacket[]>('SELECT page FROM learner_signed_applications WHERE registration_id=? ORDER BY page', [id]),
      db.execute<(RowDataPacket & { type:DocumentType; page:number })[]>('SELECT document_type AS type,page FROM learner_document_evidence WHERE registration_id=? ORDER BY document_type,page',[id]),
    ]);
    return { hasLicence:Boolean(learner.hasLicence), requiredDocuments:requiredDocuments(learner), evidence: evidence.map(({type,page}) => ({type,page})), checklist: checklist.map(({ type }) => type), pages: pages.map(({ page }) => page) };
  }

  async record(branch: string, id: string) {
    const learner = await this.learner(branch, id);
    const [documents, [payments], plan, [[account]]] = await Promise.all([
      this.documentStatus(id, learner),
      this.connections.mysql.execute<RowDataPacket[]>(`SELECT ${receiptFields} FROM learner_payments p JOIN staff_accounts a ON a.id=p.recorded_by
        WHERE p.registration_id=? ORDER BY p.receipt_number DESC`, [id]),
      this.latestPlan(this.connections.mysql, id),
      this.connections.mysql.execute<RowDataPacket[]>('SELECT mobile,must_change_password AS pending FROM student_accounts WHERE registration_id=?',[id]),
    ]);
    const paid = payments.reduce((total, payment) => total + Number(payment.amount), 0);
    const total = learner.fee === null ? null : Number(learner.fee) * 100;
    let available = Math.max(0, paid - Number(plan?.baselinePaid ?? 0));
    const schedule = plan?.schedule.map((item) => {
      const applied = Math.min(item.amount, available);
      available -= applied;
      return { ...item, remaining: item.amount - applied };
    });
    return { name: learner.name, studentAccount: { created:Boolean(account), pendingPasswordChange:Boolean(account?.pending), registeredPhone:learner.personalPhone, mobile:account?.mobile ?? sriLankanMobile(learner.personalPhone ?? '') }, ...documents, payments, total, paid, balance: total === null ? null : total - paid,
      plan: plan && { revision: plan.revision, items: schedule }, today: colomboDate.format(new Date()) };
  }

  async correctStudentMobile(branch: string, id: string, actor: string, input: string) {
    const mobile = sriLankanMobile(input);
    if (!mobile) throw new BadRequestException('Enter a 10-digit Sri Lankan mobile number starting with 07.');
    await this.transaction(async (db) => {
      const learner = await this.learner(branch,id,db,true);
      const [[account]] = await db.execute<RowDataPacket[]>('SELECT registration_id FROM student_accounts WHERE registration_id=?',[id]);
      if (account) throw new ConflictException('This student already has an account.');
      if (sriLankanMobile(learner.personalPhone ?? '') === mobile) return;
      await db.execute("UPDATE learner_registrations SET application=JSON_SET(application,'$.personalPhone',?) WHERE id=?",
        ['0'+mobile.slice(2),id]);
      await this.audit(db,actor,'student.mobile_corrected',id);
    });
  }

  async createStudentAccount(branch: string, id: string, actor: string, password: string, replaceTemporary = false) {
    const passwordHash = await hashPassword(password);
    let delivery: { recipient: string; email:string|null; medium: string | null };
    try {
      delivery = await this.transaction(async (db) => {
        const learner = await this.learner(branch,id,db,true);
        if (await this.paid(db,id) <= 0) throw new ConflictException('Record a payment before creating the student account.');
        const mobile = sriLankanMobile(learner.personalPhone ?? '');
        if (!mobile) throw new BadRequestException('The registration needs a valid Sri Lankan personal mobile number.');
        const [[existing]] = await db.execute<RowDataPacket[]>(
          'SELECT mobile,must_change_password AS pending FROM student_accounts WHERE registration_id=? FOR UPDATE',[id]);
        if (replaceTemporary) {
          if (!existing?.pending || existing.mobile !== mobile) throw new ConflictException('This account is not awaiting a temporary password change.');
          await db.execute('UPDATE student_accounts SET password_hash=? WHERE registration_id=?',[passwordHash,id]);
          await db.execute('DELETE FROM student_sessions WHERE registration_id=?',[id]);
        } else {
          if (existing) throw new ConflictException('This student already has an account.');
          await db.execute(
            'INSERT INTO student_accounts (registration_id,mobile,password_hash,created_at,must_change_password) VALUES (?,?,?,UTC_TIMESTAMP(),TRUE)',
            [id,mobile,passwordHash]);
        }
        await this.audit(db,actor,replaceTemporary ? 'student.temporary_password_replaced' : 'student.account_created',id);
        return { recipient:mobile,email:learner.email,medium:learner.medium };
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'ER_DUP_ENTRY') throw new ConflictException('This mobile number already belongs to a student account.');
      throw error;
    }
    if (this.credentials) return this.credentials.student(delivery.email,delivery.recipient,delivery.medium,password);
    if (!this.sms.enabled) return { smsStatus:'disabled' as const,emailStatus:'disabled' as const };
    const loginUrl = config.STUDENT_LOGIN_URL ?? new URL('/login',config.WEB_ORIGIN).href;
    const message = studentLogin(delivery.medium, loginUrl, '0'+delivery.recipient.slice(2), password);
    const outcome = await this.sms.getGateway().send(delivery.recipient,message);
    return { smsStatus:outcome.status,emailStatus:'disabled' as const };
  }

  updateChecklist(branch: string, id: string, actor: string, input: z.infer<typeof checklistInput>) {
    return this.transaction(async (db) => {
      const learner = await this.learner(branch, id, db, true);
      if (!requiredDocuments(learner).includes(input.type)) throw new ConflictException('This document is not required for this learner.');
      if (input.received) {
        await db.execute(`INSERT INTO learner_document_checklist (registration_id,document_type,received_by,received_at) VALUES (?,?,?,UTC_TIMESTAMP())
          ON DUPLICATE KEY UPDATE document_type=learner_document_checklist.document_type`, [id, input.type, actor]);
      } else await db.execute('DELETE FROM learner_document_checklist WHERE registration_id=? AND document_type=?', [id, input.type]);
      await this.audit(db, actor, input.received ? 'learner_doc.received' : 'learner_doc.unchecked', id);
    });
  }

  async saveSignedPage(branch: string, id: string, actor: string, input: z.infer<typeof signedInput>) {
    await this.learner(branch, id);
    const jpeg = await this.normalizeDocument(input.jpeg);
    await this.transaction(async (db) => {
      await this.learner(branch, id, db, true);
      const [[existing]] = await db.execute<(RowDataPacket & { jpeg: Buffer })[]>(
        'SELECT jpeg FROM learner_signed_applications WHERE registration_id=? AND page=?', [id, input.page]);
      if (existing) {
        if (existing.jpeg.equals(jpeg)) return;
        throw new ConflictException('This page is already filed. Use a different page number for an additional scan.');
      }
      await db.execute('INSERT INTO learner_signed_applications (registration_id,page,jpeg,recorded_by,recorded_at) VALUES (?,?,?,?,UTC_TIMESTAMP())', [id, input.page, jpeg, actor]);
      await this.audit(db, actor, 'learner_doc.application', id);
    });
  }

  private async normalizeDocument(encoded:string) {
    try {
      const bytes = Buffer.from(encoded, 'base64');
      if (bytes.toString('base64') !== encoded) throw new Error('Invalid image encoding');
      const image = sharp(bytes, { limitInputPixels: 2_000_000, failOn: 'warning' });
      if ((await image.metadata()).format !== 'jpeg') throw new Error('Invalid image');
      const jpeg = await image.jpeg({ quality: 75 }).toBuffer();
      if (jpeg.length > 65_000) throw new Error('Image too large');
      return jpeg;
    } catch {
      throw new BadRequestException('Attach a clear scan or photo of the document.');
    }
  }

  async saveEvidence(branch:string,id:string,actor:string,input:z.infer<typeof evidenceInput>) {
    await this.learner(branch,id);
    const jpeg = await this.normalizeDocument(input.jpeg);
    await this.transaction(async (db) => {
      const learner = await this.learner(branch,id,db,true);
      if (!requiredDocuments(learner).includes(input.type)) throw new ConflictException('This document is not required for this learner.');
      const [[existing]] = await db.execute<(RowDataPacket & { jpeg:Buffer })[]>(
        'SELECT jpeg FROM learner_document_evidence WHERE registration_id=? AND document_type=? AND page=?',[id,input.type,input.page]);
      if (existing) {
        if (existing.jpeg.equals(jpeg)) return;
        throw new ConflictException('This evidence page is already filed. Use a different page number.');
      }
      await db.execute(`INSERT INTO learner_document_evidence (registration_id,document_type,page,jpeg,recorded_by,recorded_at)
        VALUES (?,?,?,?,?,UTC_TIMESTAMP())`,[id,input.type,input.page,jpeg,actor]);
      await this.audit(db,actor,'learner_doc.evidence',id);
    });
  }

  async evidencePage(branch:string,id:string,type:DocumentType,page:number) {
    await this.learner(branch,id);
    const [[row]] = await this.connections.mysql.execute<(RowDataPacket & { jpeg:Buffer })[]>(
      'SELECT jpeg FROM learner_document_evidence WHERE registration_id=? AND document_type=? AND page=?',[id,type,page]);
    if (!row) throw new NotFoundException('Evidence page not found.');
    return { jpeg:row.jpeg.toString('base64') };
  }

  async signedPage(branch: string, id: string, page: number) {
    await this.learner(branch, id);
    const [[row]] = await this.connections.mysql.execute<(RowDataPacket & { jpeg: Buffer })[]>(
      'SELECT jpeg FROM learner_signed_applications WHERE registration_id=? AND page=?', [id, page]);
    if (!row) throw new NotFoundException('Application page not found.');
    return { jpeg: row.jpeg.toString('base64') };
  }

  async cashierLearners(branch: string, { search, before, overdue }: z.infer<typeof cashierQuery>) {
    const numericId = /^(?:RS-)?0*([1-9]\d{0,19})$/i.exec(search)?.[1] ?? '';
    const [rows] = await this.connections.mysql.execute<(RowDataPacket & {
      id: string; name: string; branchName: string; packageName: string | null; total: string | number | null; paid: string | number;
    })[]>(
      `SELECT CAST(r.id AS CHAR) AS id, r.full_name AS name, b.name AS branchName,
        JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.pricing.label')) AS packageName,
        CAST(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.pricing.total')) AS UNSIGNED) * 100 AS total,
        COALESCE((SELECT SUM(amount_cents) FROM learner_payments WHERE registration_id=r.id), 0) AS paid
       FROM learner_registrations r JOIN branches b ON b.id=r.branch_id
       WHERE r.branch_id=? ${before ? 'AND r.id < CAST(? AS UNSIGNED)' : ''}
         ${search ? 'AND (LOCATE(?,r.full_name)>0 OR CAST(r.id AS CHAR)=?)' : ''}
         ${overdue ? `AND ${hasOverdueInstalment}` : ''}
       ORDER BY r.id DESC LIMIT 26`,
      [branch, ...(before ? [before] : []), ...(search ? [search, numericId] : [])]);
    const items = rows.slice(0, 25).map((row) => ({
      id: row.id, name: row.name, branchName: row.branchName, packageName: row.packageName,
      balance: row.total === null ? null : Number(row.total) - Number(row.paid),
    }));
    return { items, nextBefore: rows.length > 25 ? items.at(-1)?.id : undefined };
  }

  private async latestPlan(db: Pick<PoolConnection, 'execute'>, id: string) {
    const [[plan]] = await db.execute<PlanRow[]>(
      'SELECT revision,baseline_paid_cents AS baselinePaid,schedule FROM learner_payment_plans WHERE registration_id=? ORDER BY revision DESC LIMIT 1', [id]);
    return plan ?? null;
  }

  private async paid(db: PoolConnection, id: string) {
    const [[row]] = await db.execute<RowDataPacket[]>(
      'SELECT COALESCE(SUM(amount_cents),0) AS paid FROM learner_payments WHERE registration_id=?', [id]);
    return Number(row.paid);
  }

  savePlan(branch: string, id: string, actor: string, input: z.infer<typeof planInput>) {
    return this.transaction(async (db) => {
      const learner = await this.learner(branch, id, db, true);
      const latest = await this.latestPlan(db, id);
      if ((latest?.revision ?? 0) !== input.revision) throw new ConflictException('The schedule changed. Reload the learner before trying again.');
      const paid = await this.paid(db, id);
      const schedule = input.items.map(({ dueOn, amount }) => ({ dueOn, amount: cents(amount) }));
      const balance = Number(learner.fee) * 100 - paid;
      if (learner.fee === null || balance <= 0 || schedule.reduce((sum, item) => sum + item.amount, 0) !== balance) {
        throw new ConflictException('The instalments must add up to the full outstanding balance.');
      }
      if (schedule[0].dueOn < colomboDate.format(new Date())) throw new BadRequestException('Due dates must be today or later.');
      await db.execute(
        'INSERT INTO learner_payment_plans (registration_id,revision,baseline_paid_cents,schedule,recorded_by,recorded_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP())',
        [id, input.revision + 1, paid, JSON.stringify(schedule), actor]);
      await this.audit(db, actor, 'learner_payment.plan_saved', id);
      await learnerNotice(db,id,'payment_plan',`payment-plan:${id}:${input.revision+1}`,
        paymentPlan(schedule[0].dueOn));
    });
  }

  takePayment(branch: string, id: string, actor: string, input: z.infer<typeof paymentInput>) {
    return this.transaction(async (db) => {
      const learner = await this.learner(branch, id, db, true);
      if (learner.fee === null) throw new ConflictException('Confirm a purchased package before recording a payment.');
      const parts = 'splits' in input ? input.splits.map((part) => ({
        method: part.method, amount: cents(part.amount), reference: part.reference,
        cashReceived: part.cashReceived === undefined ? null : cents(part.cashReceived),
      })).sort((a, b) => a.method.localeCompare(b.method)) : null;
      const amount = 'splits' in input ? (parts ?? []).reduce((sum, part) => sum + part.amount, 0) : cents(input.amount);
      const method = 'splits' in input ? 'Split' : input.method;
      const reference = 'splits' in input ? '' : input.reference;
      const cashReceived = 'splits' in input || input.cashReceived === undefined ? null : cents(input.cashReceived);
      const [[prior]] = await db.execute<RowDataPacket[]>(`
        SELECT CAST(registration_id AS CHAR) AS registration, recorded_by AS actor, kind,method,amount_cents AS amount,
          cash_received_cents AS cashReceived,reference,split_details AS splits
        FROM learner_payments WHERE request_id=?`, [input.id]);
      if (prior) {
        const sameSplit = parts === null ? prior.splits === null : Array.isArray(prior.splits) &&
          prior.splits.length === parts.length && parts.every((part, index) => {
            const saved = prior.splits[index];
            return saved.method === part.method && saved.amount === part.amount &&
              saved.reference === part.reference && saved.cashReceived === part.cashReceived;
          });
        if (prior.registration !== id || prior.actor !== actor || prior.kind !== input.kind || prior.method !== method ||
          prior.amount !== amount || prior.cashReceived !== cashReceived || prior.reference !== reference || !sameSplit) {
          throw new ConflictException('This payment submission is already used.');
        }
      } else {
        if (amount > Number(learner.fee) * 100 - await this.paid(db, id)) {
          throw new ConflictException('The payment exceeds the outstanding balance.');
        }
        await db.execute(`INSERT INTO learner_payments (request_id,registration_id,kind,method,amount_cents,
          cash_received_cents,reference,split_details,recorded_by,recorded_at)
          VALUES (?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())`, [input.id,id,input.kind,method,amount,cashReceived,reference,
          parts === null ? null : JSON.stringify(parts),actor]);
        await this.audit(db, actor, 'learner_payment.recorded', id);
      }
      const [[receipt]] = await db.execute<RowDataPacket[]>(
        `SELECT ${receiptFields} FROM learner_payments p JOIN staff_accounts a ON a.id=p.recorded_by WHERE p.request_id=?`, [input.id]);
      if (!prior) {
        const paid = await this.paid(db,id);
        await learnerNotice(db,id,'payment_receipt',`receipt:${receipt.receipt}`,
          paymentConfirmation(String(receipt.receipt), amount, paid, Number(learner.fee) * 100 - paid));
      }
      return receipt;
    });
  }
}

@Controller('branches/:branch/front-desk')
export class FrontDeskController {
  constructor(private readonly auth: StaffAuth, private readonly records: FrontDeskRecords) {}

  private async access(request: IncomingMessage, branch: string, operation: boolean | 'cashier' | 'documents' = false) {
    if (operation === true || operation === 'documents') verifyOrigin(request);
    parse(z.uuid(), branch);
    const actor = await this.auth.getIdentity(sessionToken(request));
    if (actor.role !== 'owner' && (!actor.branchIds.includes(branch) ||
      (actor.role !== 'front_desk' && (actor.role !== 'main_office' || (operation && operation !== 'documents'))))) {
      throw new ForbiddenException('This branch operation is outside your access.');
    }
    return actor.id;
  }

  @Get('cashier/learners')
  @Header('Cache-Control', 'no-store')
  async cashierLearners(@Req() request: IncomingMessage, @Param('branch') branch: string, @Query() query: unknown) {
    await this.access(request, branch, 'cashier');
    return this.records.cashierLearners(branch, parse(cashierQuery, query));
  }

  @Get('enquiries')
  @Header('Cache-Control', 'no-store')
  async enquiries(@Req() request: IncomingMessage, @Param('branch') branch: string) {
    await this.access(request,branch);
    return this.records.enquiries(branch);
  }

  @Post('enquiries')
  @HttpCode(204)
  async createEnquiry(@Req() request: IncomingMessage, @Param('branch') branch: string, @Body() body: unknown) {
    await this.records.createEnquiry(branch, await this.access(request,branch,true), parse(enquiryInput,body));
  }

  @Get('learners/:id')
  @Header('Cache-Control', 'no-store')
  async record(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string) {
    await this.access(request,branch);
    return this.records.record(branch,parse(registrationIdSchema,id));
  }

  @Post('learners/:id/student-mobile')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async correctStudentMobile(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Body() body: unknown) {
    const actor = await this.access(request,branch,true);
    const { mobile } = parse(z.object({ mobile:z.string().min(1).max(28) }).strict(),body);
    return this.records.correctStudentMobile(branch,parse(registrationIdSchema,id),actor,mobile);
  }

  @Post('learners/:id/student-account')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async createStudentAccount(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Body() body: unknown) {
    const actor = await this.access(request,branch,true);
    const { password, replaceTemporary } = parse(studentAccountInput,body);
    return this.records.createStudentAccount(branch,parse(registrationIdSchema,id),actor,password,replaceTemporary);
  }

  @Post('learners/:id/checklist')
  @HttpCode(204)
  async checklist(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Body() body: unknown) {
    await this.records.updateChecklist(branch,parse(registrationIdSchema,id),await this.access(request,branch,'documents'),parse(checklistInput,body));
  }

  @Post('learners/:id/application')
  @HttpCode(204)
  async upload(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Body() body: unknown) {
    await this.records.saveSignedPage(branch,parse(registrationIdSchema,id),await this.access(request,branch,'documents'),parse(signedInput,body));
  }

  @Get('learners/:id/application/:page')
  @Header('Cache-Control', 'no-store')
  async application(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Param('page') page: string) {
    await this.access(request,branch);
    return this.records.signedPage(branch,parse(registrationIdSchema,id),parse(z.coerce.number().int().min(1).max(12),page));
  }

  @Post('learners/:id/evidence')
  @HttpCode(204)
  async saveEvidence(@Req() request: IncomingMessage, @Param('branch') branch:string,@Param('id') id:string,@Body() body:unknown) {
    await this.records.saveEvidence(branch,parse(registrationIdSchema,id),await this.access(request,branch,'documents'),parse(evidenceInput,body));
  }

  @Get('learners/:id/evidence/:type/:page')
  @Header('Cache-Control','no-store')
  async evidence(@Req() request:IncomingMessage,@Param('branch') branch:string,@Param('id') id:string,@Param('type') type:string,@Param('page') page:string) {
    await this.access(request,branch);
    return this.records.evidencePage(branch,parse(registrationIdSchema,id),parse(documentType,type),parse(z.coerce.number().int().min(1).max(12),page));
  }

  @Post('learners/:id/payment-plan')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async paymentPlan(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Body() body: unknown) {
    await this.records.savePlan(branch, parse(registrationIdSchema, id), await this.access(request, branch, true), parse(planInput, body));
  }

  @Post('learners/:id/payments')
  @Header('Cache-Control', 'no-store')
  async payment(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Body() body: unknown) {
    try {
      return await this.records.takePayment(branch, parse(registrationIdSchema,id), await this.access(request,branch,true), parse(paymentInput,body));
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw new ConflictException('This payment submission is already used.');
      throw error;
    }
  }
}
