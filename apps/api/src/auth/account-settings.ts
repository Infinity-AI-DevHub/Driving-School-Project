import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, HttpCode, Injectable, Module, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import { verify } from '@node-rs/argon2';
import type { IncomingMessage } from 'node:http';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { sriLankanMobile } from '../messaging/textlk';
import { registrationIdSchema } from '../registration/contracts';
import { StaffAuth } from '../staff/auth';
import { displayNameSchema, emailSchema, passwordSchema } from '../staff/contracts';
import { parse, sessionToken, studentCookieName, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { StudentAuth, StudentModule } from '../student/student.module';
import { type Audience, type ContactField } from './contact-history';
import { digest, hashPassword, limitLogin } from './credentials';

const audienceSchema = z.enum(['staff', 'student']);
const languagePreference = z.object({ language: z.enum(['en', 'si', 'ta']) }).strict();
const preference = z.object({ displayName: displayNameSchema, textSize: z.enum(['compact','standard','large']).nullable(), reduceMotion: z.boolean() }).strict();
const passwordChange = z.object({ current: z.string().min(1).max(128), next: passwordSchema }).strict().refine((value) => value.current !== value.next);
const contactChange = z.object({
  field: z.enum(['email', 'mobile']), value: z.string().trim().min(1).max(254), confirmPrevious: z.boolean().default(false),
}).strict();
const decision = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approve'), verified: z.literal(true) }).strict(),
  z.object({ decision: z.literal('reject') }).strict(),
]);
const reviewQuery = z.object({ before: registrationIdSchema.optional(), view: z.enum(['pending','history']).default('pending') }).strict();
type Actor = { audience: Audience; id: string; session?: string };
type Account = RowDataPacket & { language: z.infer<typeof languagePreference>['language']; displayName: string; textSize: 'compact' | 'standard' | 'large' | null; reduceMotion: number; email: string | null; mobile: string | null; passwordHash: string };
type Change = RowDataPacket & { id: string; audience: Audience; accountId: string; field: ContactField; previous: string | null; proposed: string;
  status: 'pending' | 'approved' | 'rejected'; requestedAt: string; reviewedAt: string | null; reviewer: string | null };
const changeFields = `CAST(c.id AS CHAR) AS id,c.audience,c.account_id AS accountId,c.field,c.previous_value AS previous,c.proposed_value AS proposed,c.status,
  DATE_FORMAT(c.requested_at,'%Y-%m-%dT%H:%i:%sZ') AS requestedAt,DATE_FORMAT(c.reviewed_at,'%Y-%m-%dT%H:%i:%sZ') AS reviewedAt,reviewer.display_name AS reviewer`;
const tables = {
  staff: { accounts: 'staff_accounts', sessions: 'staff_sessions', id: 'id', sessionId: 'staff_id' },
  student: { accounts: 'student_accounts', sessions: 'student_sessions', id: 'registration_id', sessionId: 'registration_id' },
};

@Injectable()
class AccountSettings {
  constructor(private readonly connections: Connections) {}

  private async transaction<T>(work: (db: PoolConnection) => Promise<T>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const result = await work(db);
      await db.commit();
      return result;
    } catch (error) {
      await db.rollback();
      if ((error as { code?: string } | null)?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('This contact is already in use or has a pending request.');
      }
      throw error;
    } finally { db.release(); }
  }

  private async account(db: Pick<PoolConnection, 'execute'>, actor: Actor, lock = false) {
    const [[account]] = await db.execute<Account[]>(
      actor.audience === 'staff' ?
        `SELECT display_name AS displayName,text_size AS textSize,reduce_motion AS reduceMotion,interface_language AS language,email,mobile,password_hash AS passwordHash FROM staff_accounts WHERE id=? ${lock ? 'FOR UPDATE' : ''}` :
        `SELECT COALESCE(a.display_name,r.full_name) AS displayName,a.text_size AS textSize,a.reduce_motion AS reduceMotion,a.interface_language AS language,
         NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.email')),'null') AS email,a.mobile,a.password_hash AS passwordHash
         FROM learner_registrations r JOIN student_accounts a ON a.registration_id=r.id WHERE r.id=? ${lock ? 'FOR UPDATE' : ''}`,
      [actor.id]);
    if (!account) throw new NotFoundException('Account not found.');
    return account;
  }

  async appearance(actor: Actor) {
    const { textSize, reduceMotion, language } = await this.account(this.connections.mysql, actor);
    return { textSize, language, reduceMotion: Boolean(reduceMotion) };
  }

  async read(actor: Actor) {
    const [{ displayName, textSize, reduceMotion, language, email, mobile }, [requests]] = await Promise.all([
      this.account(this.connections.mysql, actor),
      this.connections.mysql.execute<RowDataPacket[]>(
        `SELECT field,status, DATE_FORMAT(requested_at,'%Y-%m-%dT%H:%i:%sZ') AS requestedAt
         FROM account_contact_changes WHERE audience=? AND account_id=? ORDER BY id DESC LIMIT 10`, [actor.audience, actor.id]),
    ]);
    return { displayName, textSize, reduceMotion: Boolean(reduceMotion), language, email, mobile, requests };
  }

  async preferences(actor: Actor, input: z.infer<typeof preference>) {
    const target = tables[actor.audience];
    await this.connections.mysql.execute(
      `UPDATE ${target.accounts} SET display_name=?,text_size=?,reduce_motion=? WHERE ${target.id}=?`, [input.displayName,input.textSize,input.reduceMotion,actor.id]);
  }

  async language(actor: Actor, { language }: z.infer<typeof languagePreference>) {
    const target = tables[actor.audience];
    await this.connections.mysql.execute(
      `UPDATE ${target.accounts} SET interface_language=? WHERE ${target.id}=?`, [language, actor.id]);
  }

  async password(actor: Actor, input: z.infer<typeof passwordChange>, ip: string) {
    await limitLogin(this.connections, actor.audience, actor.id, ip, 'password-change');
    const account = await this.account(this.connections.mysql, actor);
    if (!await verify(account.passwordHash, input.current)) throw new BadRequestException('Current password is incorrect.');
    const replacement = await hashPassword(input.next);
    const target = tables[actor.audience];
    await this.transaction(async (db) => {
      const current = await this.account(db, actor, true);
      const [[session]] = await db.execute<RowDataPacket[]>(
        `SELECT token_hash FROM ${target.sessions} WHERE token_hash=? AND ${target.sessionId}=? AND expires_at>UTC_TIMESTAMP()`, [digest(actor.session ?? ''),actor.id]);
      if (!session || current.passwordHash !== account.passwordHash) throw new ConflictException('Sign in again to change your password.');
      await db.execute(`UPDATE ${target.accounts} SET password_hash=? WHERE ${target.id}=?`, [replacement,actor.id]);
      await this.revoke(db, actor);
    });
  }

  request(actor: Actor, input: z.infer<typeof contactChange>) {
    const value = input.field === 'email' ? parse(emailSchema, input.value) : sriLankanMobile(input.value);
    if (!value) throw new BadRequestException('Enter a valid Sri Lankan mobile number.');
    return this.transaction(async (db) => {
      const account = await this.account(db, actor, true);
      if (account[input.field] === value) throw new BadRequestException('You already use this contact.');
      const [[pending]] = await db.execute<RowDataPacket[]>(
        'SELECT id FROM account_contact_changes WHERE audience=? AND account_id=? AND field=? AND status=\'pending\'',
        [actor.audience, actor.id, input.field]);
      if (pending) throw new ConflictException('A change to this contact is already awaiting review.');
      const [[previous]] = await db.execute<RowDataPacket[]>(
        `SELECT id FROM account_contact_changes WHERE audience=? AND account_id=? AND field=? AND status='approved'
         AND (previous_value=? OR proposed_value=?) LIMIT 1`, [actor.audience,actor.id,input.field,value,value]);
      if (previous && !input.confirmPrevious) return { status: 'confirm_previous' };
      await db.execute(
        `INSERT INTO account_contact_changes (audience,account_id,field,previous_value,proposed_value,requested_at)
         VALUES (?,?,?,?,?,UTC_TIMESTAMP())`, [actor.audience,actor.id,input.field,account[input.field],value]);
      return { status: 'pending' };
    });
  }

  async reviews({ before, view }: z.infer<typeof reviewQuery>) {
    const [rows] = await this.connections.mysql.execute<(Change & { name: string | null })[]>(
      `SELECT ${changeFields},COALESCE(staff.display_name,r.full_name) AS name
       FROM account_contact_changes c LEFT JOIN staff_accounts reviewer ON reviewer.id=c.reviewed_by
       LEFT JOIN staff_accounts staff ON c.audience='staff' AND staff.id=c.account_id
       LEFT JOIN learner_registrations r ON r.id=CASE WHEN c.audience='student' THEN CAST(c.account_id AS UNSIGNED) END
       WHERE ${view === 'pending' ? "c.status='pending'" : "c.status<>'pending'"}
       ${before ? 'AND c.id < CAST(? AS UNSIGNED)' : ''} ORDER BY c.id DESC LIMIT 31`, before ? [before] : []);
    return { items: rows.slice(0,30), nextBefore: rows.length > 30 ? rows[29].id : undefined };
  }

  async review(owner: string, id: string, input: z.infer<typeof decision>) {
    const [[initial]] = await this.connections.mysql.execute<Change[]>(
      'SELECT audience,account_id AS accountId FROM account_contact_changes WHERE id=?', [id]);
    if (!initial) throw new NotFoundException('Contact request not found.');
    return this.transaction(async (db) => {
      const actor = { audience: initial.audience, id: initial.accountId };
      const account = await this.account(db, actor, true);
      const [[reviewer]] = await db.execute<RowDataPacket[]>('SELECT role FROM staff_accounts WHERE id=? FOR SHARE', [owner]);
      if (reviewer?.role !== 'owner') throw new ForbiddenException('Owner access is required.');
      const [[change]] = await db.execute<Change[]>(
        `SELECT field,previous_value AS previous,proposed_value AS proposed,status,reviewed_by AS reviewer
         FROM account_contact_changes WHERE id=? FOR UPDATE`, [id]);
      const status = input.decision === 'approve' ? 'approved' : 'rejected';
      if (change.status !== 'pending') {
        if (change.status === status && change.reviewer === owner) return;
        throw new ConflictException('This contact request has already been reviewed.');
      }
      if (status === 'approved') {
        if (account[change.field] !== change.previous) throw new ConflictException('The contact changed since submission. Reject this request so the account holder can resubmit.');
        if (actor.audience === 'staff') {
          await db.execute(`UPDATE staff_accounts SET ${change.field === 'email' ? 'email' : 'mobile'}=? WHERE id=?`, [change.proposed,actor.id]);
        } else {
          await db.execute(`UPDATE learner_registrations SET application=JSON_SET(application,?,?) WHERE id=?`,
            [change.field === 'email' ? '$.email' : '$.personalPhone',change.proposed,actor.id]);
          if (change.field === 'mobile') await db.execute('UPDATE student_accounts SET mobile=? WHERE registration_id=?', [change.proposed,actor.id]);
        }
        if ((actor.audience === 'staff' && change.field === 'email') || (actor.audience === 'student' && change.field === 'mobile')) await this.revoke(db, actor);
      }
      await db.execute('UPDATE account_contact_changes SET status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP() WHERE id=?', [status,owner,id]);
      await db.execute('INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,?,?,UTC_TIMESTAMP())',
        [owner, `contact_change.${status}`, id]);
    });
  }

  private async revoke(db: PoolConnection, actor: Actor) {
    const target = tables[actor.audience];
    await db.execute(`DELETE FROM ${target.sessions} WHERE ${target.sessionId}=?`, [actor.id]);
  }
}

@Controller('settings')
class SettingsController {
  constructor(private readonly settings: AccountSettings, private readonly staff: StaffAuth, private readonly students: StudentAuth) {}

  private async actor(request: IncomingMessage, value: string): Promise<Actor> {
    const audience = parse(audienceSchema,value);
    const session = sessionToken(request, audience === 'student' ? studentCookieName : undefined);
    const account = audience === 'staff' ? await this.staff.getIdentity(session) : await this.students.registration(session);
    return { audience, id: account.id, session };
  }

  private async owner(request: IncomingMessage) {
    const actor = await this.staff.getIdentity(sessionToken(request));
    if (actor.role !== 'owner') throw new ForbiddenException('Owner access is required.');
    return actor.id;
  }

  @Get('contact-reviews/list')
  @Header('Cache-Control', 'no-store')
  async reviews(@Req() request: IncomingMessage, @Query() query: unknown) {
    await this.owner(request);
    return this.settings.reviews(parse(reviewQuery, query));
  }

  @Post('contact-reviews/:id')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  async review(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    await this.settings.review(await this.owner(request), parse(registrationIdSchema,id), parse(decision,body));
  }

  @Get(':audience/appearance')
  @Header('Cache-Control', 'no-store')
  async appearance(@Req() request: IncomingMessage, @Param('audience') audience: string) {
    return this.settings.appearance(await this.actor(request,audience));
  }

  @Get(':audience')
  @Header('Cache-Control', 'no-store')
  async read(@Req() request: IncomingMessage, @Param('audience') audience: string) {
    return this.settings.read(await this.actor(request,audience));
  }

  @Post(':audience/preferences')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  async preferences(@Req() request: IncomingMessage, @Param('audience') audience: string, @Body() body: unknown) {
    verifyOrigin(request);
    await this.settings.preferences(await this.actor(request,audience), parse(preference,body));
  }

  @Post(':audience/language')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  async language(@Req() request: IncomingMessage, @Param('audience') audience: string, @Body() body: unknown) {
    verifyOrigin(request);
    await this.settings.language(await this.actor(request, audience), parse(languagePreference, body));
  }

  @Post(':audience/password')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  async password(@Req() request: IncomingMessage, @Param('audience') audience: string, @Body() body: unknown) {
    verifyOrigin(request);
    await this.settings.password(await this.actor(request,audience), parse(passwordChange,body), request.socket.remoteAddress ?? 'unknown');
  }

  @Post(':audience/contact')
  @Header('Cache-Control', 'no-store')
  async contact(@Req() request: IncomingMessage, @Param('audience') audience: string, @Body() body: unknown) {
    verifyOrigin(request);
    return this.settings.request(await this.actor(request,audience), parse(contactChange,body));
  }
}

@Module({ imports: [StaffModule, StudentModule], providers: [AccountSettings], controllers: [SettingsController] })
export class SettingsModule {}
