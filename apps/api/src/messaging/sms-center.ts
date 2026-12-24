import { createHash } from 'node:crypto';
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, HttpException, Injectable, Logger, Module, Post, Query, Req, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { config } from '../infrastructure/config';
import { Connections } from '../infrastructure/connections';
import { registrationIdSchema } from '../registration/contracts';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { noticesEnabled, school } from './learner-notices';
import { bookingMessage, instalmentReminder, learnerMessage, smsMedium } from './sms-templates';
import { MessagingModule, SmsService } from './messaging.module';
import { sriLankanMobile } from './textlk';

const recipients = z.object({ studentIds: z.array(registrationIdSchema).max(50), numbers: z.array(z.string().trim().min(1).max(30)).max(50) }).strict();
const draft = recipients.extend({ message: z.string().trim().min(1).max(480), englishMessage:z.string().trim().min(1).max(480).optional(), medium:z.enum(['en','si','ta']).optional() }).strict();
const submit = draft.extend({ id: z.uuid(), confirmed: z.literal(true), reviewedNumbers: z.array(z.string().regex(/^947\d{8}$/)).min(1).max(50) }).strict();
const directoryQuery = z.object({ search: z.string().trim().max(160).default(''), branch: z.uuid().optional(), medium:z.enum(['en','si','ta']).optional() }).strict();
type Recipient = { number: string; studentId: string | null; name: string | null };
type StudentRow = RowDataPacket & { id: string; name: string; number: string | null; branch: string; medium: string | null };
type Dispatch = RowDataPacket & { id: string; eventKey: string; recipient: string | null; registrationId: string | null; category: string; message: string; bookingId: string | null;
  expectedStart: string | null; expectedCancelled: number | null };
const studentFields = `CAST(r.id AS CHAR) AS id,r.full_name AS name,b.name AS branch,
 NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.personalPhone')),'null') AS number,
 JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.theoryMedium')) AS medium`;

const colomboDate = new Intl.DateTimeFormat('en-CA',{ timeZone:'Asia/Colombo',dateStyle:'short' });
const colomboHour = new Intl.DateTimeFormat('en-GB',{ timeZone:'Asia/Colombo',hour:'numeric',hourCycle:'h23' });
type InstalmentPlan = RowDataPacket & { id:string; revision:number; schedule:{ dueOn:string; amount:number }[] | string; baseline:number|string; paid:number|string; medium:string|null };
const planFields = `CAST(p.registration_id AS CHAR) AS id,p.revision,p.schedule,p.baseline_paid_cents AS baseline,
  COALESCE((SELECT SUM(lp.amount_cents) FROM learner_payments lp WHERE lp.registration_id=p.registration_id),0) AS paid`;
function instalmentOpen(plan: InstalmentPlan, date: string) {
  const schedule = typeof plan.schedule === 'string' ? JSON.parse(plan.schedule) as {dueOn:string;amount:number}[] : plan.schedule;
  return Array.isArray(schedule) && schedule.some((item) => item.dueOn===date) &&
    schedule.filter((item) => item.dueOn<=date).reduce((sum,item) => sum+item.amount,0) > Number(plan.paid)-Number(plan.baseline);
}
const unapprovedMovement = `g.last_fix BETWEEN UTC_TIMESTAMP()-INTERVAL 2 MINUTE AND UTC_TIMESTAMP()
  AND JSON_EXTRACT(g.last_position,'$.speed')>10
  AND NOT EXISTS(SELECT 1 FROM vehicle_handovers h WHERE h.vehicle_id=v.id AND h.released_at IS NOT NULL AND h.returned_at IS NULL)
  AND NOT EXISTS(SELECT 1 FROM training_bookings b WHERE b.vehicle_id=v.id AND b.started_at IS NOT NULL AND b.completed_at IS NULL)`;

@Injectable()
export class SmsCenter implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SmsCenter.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private stopping = false;
  constructor(private readonly connections: Connections, private readonly gateway: SmsService) {}

  private get fleetAlertsEnabled() {
    return noticesEnabled() && config.SMS_FLEET_ALERTS_ENABLED==='true' && config.WEGAGPS_ENABLED==='true' &&
      Boolean(config.WEGAGPS_API_KEY && config.WEGAGPS_API_KEY!=='WEGAGPS_API_KEY_PLACEHOLDER');
  }
  async diagnostics(force = false) { return this.gateway.enabled ? this.gateway.getGateway().diagnostics(force) : null; }

  get status() { return { enabled: this.gateway.enabled, automatic: noticesEnabled(),
    examReminders: this.gateway.enabled && (noticesEnabled() || config.DMT_AUTO_REMINDERS==='true'), fleetAlerts: this.fleetAlertsEnabled }; }

  onModuleInit() {
    if (!this.gateway.enabled) return;
    this.timer = setInterval(() => void this.run(), 15_000).unref();
    void this.run();
  }
  onModuleDestroy() { this.stopping = true; clearInterval(this.timer); }

  async directory({ search, branch, medium }: z.infer<typeof directoryQuery>) {
    const id = /^(?:RS-)?0*([1-9]\d{0,19})$/i.exec(search)?.[1] ?? '';
    const [rows] = await this.connections.mysql.execute<StudentRow[]>(
      `SELECT ${studentFields} FROM learner_registrations r JOIN branches b ON b.id=r.branch_id
       WHERE TRUE ${branch ? 'AND r.branch_id=?' : ''} ${search ? 'AND (LOCATE(?,r.full_name)>0 OR CAST(r.id AS CHAR)=?)' : ''}
       ${medium ? "AND CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.theoryMedium')) IN ('si','ta') THEN JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.theoryMedium')) ELSE 'en' END=?" : ''}
       ORDER BY r.id DESC LIMIT 30`, [...(branch?[branch]:[]),...(search?[search,id]:[]),...(medium?[medium]:[])]);
    return rows.map((row) => ({ ...row, number: sriLankanMobile(row.number ?? ''), medium: smsMedium(row.medium) }));
  }

  async preview(input: z.infer<typeof draft>) {
    if ((input.medium==='si'||input.medium==='ta') && !input.englishMessage) throw new BadRequestException('Enter the English version of the SMS.');
    if (input.englishMessage && input.medium!=='si' && input.medium!=='ta') throw new BadRequestException('Choose Sinhala or Tamil to include an English version.');
    const found = new Map<string, Recipient>();
    const ids = [...new Set(input.studentIds)];
    if (ids.length) {
      const [rows] = await this.connections.mysql.query<StudentRow[]>(
        `SELECT ${studentFields} FROM learner_registrations r JOIN branches b ON b.id=r.branch_id WHERE r.id IN (?) ORDER BY r.id`, [ids]);
      if (rows.length !== ids.length) throw new BadRequestException('A selected registration is no longer available.');
      for (const row of rows) {
        if (!input.medium && smsMedium(row.medium)!=='en') throw new BadRequestException('Choose the registered student medium and enter both language versions.');
        if (input.medium && smsMedium(row.medium)!==input.medium) throw new BadRequestException('The selected student has a different registered medium.');
        const number = sriLankanMobile(row.number ?? '');
        if (!number) throw new BadRequestException(`${row.name} has no valid Sri Lankan mobile number.`);
        found.set(number,{ number,studentId:row.id,name:row.name });
      }
    }
    for (const raw of input.numbers) {
      const number = sriLankanMobile(raw);
      if (!number) throw new BadRequestException('Check the manually entered Sri Lankan mobile numbers.');
      if (!found.has(number)) found.set(number,{ number,studentId:null,name:null });
    }
    if (!found.size || found.size>50) throw new BadRequestException('Select between 1 and 50 unique recipients.');
    return { recipients:[...found.values()], message:input.englishMessage ? `${input.message}\n\n${input.englishMessage}` : input.message };
  }

  async submit(owner: string, input: z.infer<typeof submit>) {
    this.gateway.getGateway();
    const requestHash = createHash('sha256').update(JSON.stringify([owner,input.message,[...new Set(input.studentIds)].sort(),
      [...new Set(input.numbers.map((number) => sriLankanMobile(number)))].sort(),...(input.medium?[input.medium]:[]),...(input.englishMessage?[input.englishMessage]:[])])).digest('hex');
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [[actor]] = await db.execute<RowDataPacket[]>('SELECT role FROM staff_accounts WHERE id=? FOR UPDATE',[owner]);
      if (actor?.role!=='owner') throw new ForbiddenException('Owner access is required.');
      const [[prior]] = await db.execute<RowDataPacket[]>('SELECT actor_id AS actor,request_hash AS hash FROM sms_campaigns WHERE id=?',[input.id]);
      if (prior) {
        if (prior.actor!==owner || prior.hash!==requestHash) throw new ConflictException('This SMS submission has already been used.');
        await db.commit(); return { id:input.id };
      }
      const [[usage]] = await db.execute<RowDataPacket[]>(
        'SELECT COUNT(*) AS count FROM sms_campaigns WHERE actor_id=? AND created_at>=UTC_TIMESTAMP()-INTERVAL 1 MINUTE',[owner]);
      if (Number(usage.count)>=6) throw new HttpException('Too many sends. Try again in a minute.',429);
      const message = await this.preview(input);
      const reviewed = [...input.reviewedNumbers].sort();
      const actual = message.recipients.map(({ number }) => number).sort();
      if (JSON.stringify(reviewed)!==JSON.stringify(actual)) throw new ConflictException('Recipients changed. Review the updated list before sending.');
      await db.execute('INSERT INTO sms_campaigns (id,actor_id,request_hash,created_at) VALUES (?,?,?,UTC_TIMESTAMP())',[input.id,owner,requestHash]);
      const values = message.recipients.map(({ number,studentId },index) => [`custom:${input.id}:${index}`,'custom',input.id,studentId,number,message.message]);
      await db.execute(
        `INSERT INTO sms_outbox (event_key,category,campaign_id,registration_id,recipient,message,due_at,expires_at)
         VALUES ${values.map(()=>' (?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 24 HOUR)').join(',')}`,values.flat());
      await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,'sms.campaign_queued',?,UTC_TIMESTAMP())",[owner,input.id]);
      await db.commit();
      return { id:input.id };
    } catch(error) {
      await db.rollback();
      if ((error as { code?:string })?.code==='ER_DUP_ENTRY') throw new ConflictException('This SMS submission has already been used.');
      throw error;
    } finally { db.release(); }
  }

  async history(before?:string) {
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(
      `SELECT CAST(o.id AS CHAR) AS id,o.category,o.campaign_id AS campaign,o.status,o.provider_reference AS providerReference,
       CASE WHEN o.recipient IS NULL THEN NULL ELSE CONCAT('•••• ',RIGHT(o.recipient,4)) END AS number,
       DATE_FORMAT(o.updated_at,'%Y-%m-%dT%H:%i:%sZ') AS updatedAt,r.full_name AS student
       FROM sms_outbox o LEFT JOIN learner_registrations r ON r.id=o.registration_id
       ${before?'WHERE o.id<CAST(? AS UNSIGNED)':''} ORDER BY o.id DESC LIMIT 31`,before?[before]:[]);
    return { items:rows.slice(0,30), nextBefore:rows.length>30?rows[29].id:undefined };
  }

  private async scheduleReminders() {
    const [rows] = await this.connections.mysql.execute<(RowDataPacket & { id:string; registration:string; at:string; stamp:string; medium:string|null })[]>(
      `SELECT b.id,CAST(b.registration_id AS CHAR) AS registration,DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS at,
       DATE_FORMAT(s.starts_at,'%Y-%m-%d %H:%i:%s') AS stamp,
       JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.theoryMedium')) AS medium
       FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id JOIN learner_registrations r ON r.id=b.registration_id
       WHERE s.cancelled_at IS NULL AND b.started_at IS NULL AND b.booked_at<UTC_TIMESTAMP()-INTERVAL 30 MINUTE
       AND s.starts_at BETWEEN UTC_TIMESTAMP()+INTERVAL 1 HOUR AND UTC_TIMESTAMP()+INTERVAL 24 HOUR
       AND NOT EXISTS(SELECT 1 FROM sms_outbox WHERE event_key=CONCAT('lesson-reminder:',b.id,':',DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ')))
       ORDER BY s.starts_at,b.id LIMIT 40`);
    for (const row of rows) {
      await this.connections.mysql.execute(
        `INSERT INTO sms_outbox (event_key,category,registration_id,message,due_at,expires_at,booking_id,expected_start,expected_cancelled)
         VALUES (?,'lesson_reminder',?,?,UTC_TIMESTAMP(),?,?,?,FALSE)
         ON DUPLICATE KEY UPDATE event_key=sms_outbox.event_key`,
        [`lesson-reminder:${row.id}:${row.at}`,row.registration,learnerMessage(row.medium,bookingMessage(row.at,'reminder')),
          row.stamp,row.id,row.stamp]);
    }
  }

  private async scheduleInstalmentReminders(now: Date) {
    if (Number(colomboHour.format(now))<9) return;
    const db=this.connections.mysql;
    for (const offset of [1,0]) {
      const date=colomboDate.format(new Date(now.getTime()+offset*86400_000));
      const suffix=offset === 0 ? ':today' : '';
      const expires=colomboDate.format(new Date(now.getTime()+86400_000));
      const [plans]=await db.execute<InstalmentPlan[]>(
        `SELECT ${planFields}, JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.theoryMedium')) AS medium FROM learner_payment_plans p
         JOIN learner_registrations r ON r.id=p.registration_id
         WHERE p.revision=(SELECT MAX(revision) FROM learner_payment_plans WHERE registration_id=p.registration_id)
         AND JSON_SEARCH(p.schedule,'one',?,NULL,'$[*].dueOn') IS NOT NULL
         AND (SELECT COALESCE(SUM(lp.amount_cents),0) FROM learner_payments lp WHERE lp.registration_id=p.registration_id)
           < p.baseline_paid_cents+COALESCE((
             SELECT SUM(a.amount) FROM JSON_TABLE(p.schedule,'$[*]' COLUMNS(due_on VARCHAR(10) PATH '$.dueOn',amount BIGINT PATH '$.amount')) a
             WHERE a.due_on<=?
           ),0)
         AND NOT EXISTS(SELECT 1 FROM sms_outbox o WHERE o.event_key=CONCAT('instalment:',p.registration_id,':',p.revision,':',?,?))
         ORDER BY p.registration_id LIMIT 40`,[date,date,date,suffix]);
      for (const plan of plans) if (instalmentOpen(plan,date)) {
        await db.execute(
          `INSERT INTO sms_outbox (event_key,category,registration_id,message,due_at,expires_at)
           VALUES (?,'instalment_reminder',?,?,UTC_TIMESTAMP(),? - INTERVAL 330 MINUTE)
           ON DUPLICATE KEY UPDATE event_key=sms_outbox.event_key`,
          [`instalment:${plan.id}:${plan.revision}:${date}${suffix}`,plan.id,learnerMessage(plan.medium,instalmentReminder(date,offset===0)),`${expires} 00:00:00`]);
      }
    }
  }

  private async scheduleFleetAlerts() {
    await this.connections.mysql.execute(
      `INSERT INTO sms_outbox (event_key,category,recipient,message,due_at,expires_at)
       SELECT CONCAT('fleet-movement:',v.id,':',a.id,':',DATE(UTC_TIMESTAMP()+INTERVAL 330 MINUTE)),
         'fleet_movement',a.mobile,CONCAT(?,v.registration_plate,' is moving without an open approved handover or lesson. Check GPS tracking.'),
         UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 5 MINUTE
       FROM fleet_gps_assignments g JOIN fleet_vehicles v ON v.id=g.active_vehicle
       JOIN staff_accounts a ON a.role='owner' AND a.mobile REGEXP '^947[0-9]{8}$'
       WHERE ${unapprovedMovement}
       AND NOT EXISTS(SELECT 1 FROM sms_outbox o WHERE o.event_key=CONCAT('fleet-movement:',v.id,':',a.id,':',DATE(UTC_TIMESTAMP()+INTERVAL 330 MINUTE)))
       ORDER BY g.last_fix LIMIT 20
       ON DUPLICATE KEY UPDATE event_key=sms_outbox.event_key`,[school]);
  }

  private async run() {
    if (this.running || this.stopping) return;
    this.running=true;
    try {
      const db=this.connections.mysql;
      await db.execute("UPDATE sms_outbox SET status='unknown',message='',recipient=RIGHT(recipient,4),updated_at=UTC_TIMESTAMP() WHERE status='sending' AND updated_at<UTC_TIMESTAMP()-INTERVAL 2 MINUTE LIMIT 200");
      await db.execute("UPDATE sms_outbox SET status='skipped',message='',recipient=RIGHT(recipient,4),updated_at=UTC_TIMESTAMP() WHERE status='pending' AND expires_at<=UTC_TIMESTAMP() LIMIT 200");
      if (noticesEnabled()) {
        await this.scheduleReminders();
        await this.scheduleInstalmentReminders(new Date());
      }
      if (this.fleetAlertsEnabled) await this.scheduleFleetAlerts();
      const [rows]=await db.execute<Dispatch[]>(
        `SELECT CAST(id AS CHAR) AS id,event_key AS eventKey,recipient,CAST(registration_id AS CHAR) AS registrationId,category,message,booking_id AS bookingId,
         DATE_FORMAT(expected_start,'%Y-%m-%d %H:%i:%s') AS expectedStart,expected_cancelled AS expectedCancelled
         FROM sms_outbox WHERE status='pending' AND due_at<=UTC_TIMESTAMP() AND expires_at>UTC_TIMESTAMP()
         AND (category='custom' OR ?) AND (category<>'fleet_movement' OR ?) ORDER BY due_at,id LIMIT 24`,[noticesEnabled(),this.fleetAlertsEnabled]);
      for (const row of rows) {
        if (this.stopping) break;
        await this.dispatch(row);
      }
    } catch { this.logger.warn('Could not process the SMS outbox.'); }
    finally { this.running=false; }
  }

  private async dispatch(row: Dispatch) {
    const db=this.connections.mysql;
    const [claim]=await db.execute<ResultSetHeader>(
      "UPDATE sms_outbox SET status='sending',updated_at=UTC_TIMESTAMP() WHERE id=? AND status='pending' AND expires_at>UTC_TIMESTAMP()",[row.id]);
    if (!claim.affectedRows) return;
    let number=row.recipient;
    if (row.registrationId) {
      const [[account]]=await db.execute<RowDataPacket[]>(
        "SELECT JSON_UNQUOTE(JSON_EXTRACT(application,'$.personalPhone')) AS mobile FROM learner_registrations WHERE id=?",[row.registrationId]);
      const current=sriLankanMobile(account?.mobile ?? '');
      // A custom message is approved for the reviewed number. Skip if that student's number changed.
      number=row.category==='custom' && current!==number ? null : current;
    }
    if (number && row.bookingId) {
      const [[booking]]=await db.execute<RowDataPacket[]>(
        `SELECT DATE_FORMAT(s.starts_at,'%Y-%m-%d %H:%i:%s') AS startsAt,s.cancelled_at IS NOT NULL AS cancelled,b.started_at AS started
         FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id WHERE b.id=?`,[row.bookingId]);
      if (!booking || booking.startsAt!==row.expectedStart || Boolean(booking.cancelled)!==Boolean(row.expectedCancelled) || booking.started) number=null;
    }
    if (number && row.category==='instalment_reminder') {
      const [,registration,revision,date]=row.eventKey.split(':');
      const [[plan]]=await db.execute<InstalmentPlan[]>(
        `SELECT ${planFields} FROM learner_payment_plans p WHERE p.registration_id=? ORDER BY p.revision DESC LIMIT 1`,[registration]);
      if (!plan || String(plan.revision)!==revision || !instalmentOpen(plan,date)) number=null;
    }
    if (number && row.category==='fleet_movement') {
      const [,vehicle,owner] = row.eventKey.split(':');
      const [[active]] = await db.execute<RowDataPacket[]>(
        `SELECT 1 FROM fleet_gps_assignments g JOIN fleet_vehicles v ON v.id=g.active_vehicle
         JOIN staff_accounts a ON a.id=? AND a.role='owner' AND a.mobile=?
         WHERE v.id=? AND ${unapprovedMovement}`, [owner,number,vehicle]);
      if (!active) number=null;
    }
    const result=number ? await this.gateway.getGateway().send(number,row.message) : { status:'skipped' as const };
    await db.execute("UPDATE sms_outbox SET status=?,message='',recipient=RIGHT(COALESCE(recipient,?),4),provider_reference=?,updated_at=UTC_TIMESTAMP() WHERE id=? AND status='sending'",
      [result.status,number,result.status==='accepted'?result.providerReference:null,row.id]);
  }
}

@Controller('staff/sms')
class SmsController {
  constructor(private readonly auth:StaffAuth,private readonly center:SmsCenter) {}
  private async owner(req:IncomingMessage) {
    const actor=await this.auth.getIdentity(sessionToken(req));
    if (actor.role!=='owner') throw new ForbiddenException('Only the owner can manage SMS.');
    return actor;
  }
  @Get()
  @Header('Cache-Control','no-store')
  async status(@Req() req:IncomingMessage) { await this.owner(req); return this.center.status; }

  @Get('diagnostics')
  @Header('Cache-Control','no-store')
  async diagnostics(@Req() req:IncomingMessage,@Query('refresh') refresh:unknown) { await this.owner(req); return { diagnostics:await this.center.diagnostics(parse(z.literal('1').optional(),refresh)==='1') }; }

  @Get('students')
  @Header('Cache-Control','no-store')
  async directory(@Req() req:IncomingMessage,@Query() query:unknown) {
    await this.owner(req); return this.center.directory(parse(directoryQuery,query));
  }

  @Get('history')
  @Header('Cache-Control','no-store')
  async history(@Req() req:IncomingMessage,@Query('before') before:unknown) {
    await this.owner(req); return this.center.history(parse(registrationIdSchema.optional(),before));
  }

  @Post('preview')
  @Header('Cache-Control','no-store')
  async preview(@Req() req:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(req); await this.owner(req); return this.center.preview(parse(draft,body));
  }

  @Post('send')
  @Header('Cache-Control','no-store')
  async send(@Req() req:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(req);
    return this.center.submit((await this.owner(req)).id,parse(submit,body));
  }
}
@Module({ imports:[StaffModule,MessagingModule],controllers:[SmsController],providers:[SmsCenter] })
export class SmsCenterModule {}
