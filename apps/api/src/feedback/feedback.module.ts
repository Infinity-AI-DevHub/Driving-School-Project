import { Body, ConflictException, Controller, ForbiddenException, Get, Header, Injectable, Module, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { StaffAuth } from '../staff/auth';
import { StaffModule } from '../staff/staff.module';
import { parse, sessionToken, studentCookieName, verifyOrigin } from '../staff/http';
import { StudentAuth, StudentModule } from '../student/student.module';

const categories = z.enum(['Complaint','Suggestion','Question','Other']);
const statuses = z.enum(['Open','In review','Resolved']);
const kinds = z.enum(['practical','theory','mock']);
const contextSchema = z.object({ kind:kinds,id:z.string().min(1).max(36) }).strict();
const messageSchema = z.object({ id:z.uuid(),body:z.string().trim().min(1).max(5000) }).strict();
const submission = messageSchema.extend({ category:categories,subject:z.string().trim().min(1).max(160),context:contextSchema.optional() });
const ownerQuery = z.object({ search:z.string().trim().max(160).default(''), branch:z.uuid().optional(),status:statuses.optional(),category:categories.optional(), offset:z.coerce.number().int().min(0).max(100000).default(0) }).strict();
const contextQuery = z.object({kind:kinds,search:z.string().trim().max(160).default('')}).strict();

type ContextKind = z.infer<typeof kinds>;
type Context = RowDataPacket & { id:string; title:string; occurredAt:string | null };
const sqlTime = (column:string) => `DATE_FORMAT(${column},'%Y-%m-%dT%H:%i:%sZ')`;
const ticketFields = `f.id,f.category,f.subject,f.status,f.context_kind AS contextKind,f.context_snapshot AS context,
  ${sqlTime('f.created_at')} AS createdAt,${sqlTime('f.updated_at')} AS updatedAt`;
const identityFields = `CAST(r.id AS CHAR) AS registrationId,r.full_name AS name,b.name AS branch,r.branch_id AS branchId,
  r.vehicle_classes AS vehicleClasses,DATE_FORMAT(r.registered_on,'%Y-%m-%d') AS registeredOn,
  JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.personalPhone')) AS phone,JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.email')) AS email,
  JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.pricing.label')) AS packageName`;

@Injectable()
export class LearnerFeedback {
  constructor(private readonly connections:Connections) {}

  private async transaction<T>(action:(db:PoolConnection)=>Promise<T>) {
    const db=await this.connections.mysql.getConnection();
    try { await db.beginTransaction(); const result=await action(db); await db.commit(); return result; }
    catch(error) { await db.rollback(); throw error; }
    finally { db.release(); }
  }

  async contexts(registration:string,kind:ContextKind,search:string,selected?:string,db:Pick<PoolConnection,'execute'>=this.connections.mysql) {
    // Access is based on the student's own activity records, including after their theory portal is locked.
    const sources:Record<ContextKind,string> = {
      practical: `SELECT bk.id,CONCAT('Class ',bk.class_code,' · ',a.display_name,' · ',v.registration_plate) AS title,
        ${sqlTime('bk.started_at')} AS occurredAt,${sqlTime('bk.completed_at')} AS completedAt,
        a.display_name AS instructor,v.registration_plate AS vehicle,b.name AS branch,bk.class_code AS vehicleClass,bk.score,bk.topics,bk.comments
        FROM training_bookings bk JOIN training_slots s ON s.id=bk.slot_id JOIN staff_accounts a ON a.id=s.instructor_id
        JOIN branches b ON b.id=s.branch_id JOIN fleet_vehicles v ON v.id=bk.vehicle_id
        WHERE bk.registration_id=? AND bk.started_at IS NOT NULL`,
      theory: `SELECT CAST(p.lecture_id AS CHAR) AS id,COALESCE(c.title,CONCAT('Theory lesson ',p.lecture_id)) AS title,
        ${sqlTime('p.last_seen')} AS occurredAt,${sqlTime('p.read_at')} AS readAt,p.active_seconds AS activeSeconds,c.medium
        FROM student_lecture_progress p JOIN learner_registrations r ON r.id=p.registration_id
        LEFT JOIN learning_catalog c ON c.kind='theory' AND (c.id=p.lecture_id OR (c.medium=COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.theoryMedium')),'en')
          AND JSON_EXTRACT(c.content,'$.legacyNumber')=p.lecture_id)) WHERE p.registration_id=?`,
      mock: `SELECT m.id,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(m.authored_paper,'$.title')),c.title,CONCAT('Mock paper ',m.paper_number)) AS title,
        ${sqlTime('m.started_at')} AS occurredAt,${sqlTime('m.submitted_at')} AS submittedAt,m.paper_number AS paperNumber,m.medium,m.score
        FROM student_mock_attempts m LEFT JOIN learning_catalog c ON c.kind='exam' AND (c.id=m.paper_number OR (c.medium=m.medium AND JSON_EXTRACT(c.content,'$.legacyNumber')=m.paper_number))
        WHERE m.registration_id=?`,
    };
    const [rows]=await db.execute<Context[]>(`SELECT * FROM (${sources[kind]}) activity WHERE TRUE
      ${selected ? 'AND id=?' : ''} ${search ? 'AND (LOCATE(?,title)>0 OR LOCATE(?,COALESCE(occurredAt,\'\'))>0 OR LOCATE(?,id)>0)' : ''}
      ORDER BY occurredAt DESC,id LIMIT 50`,[registration,...(selected?[selected]:[]),...(search?[search,search,search]:[])]);
    return rows;
  }

  async studentList(registration:string,offset:number) {
    const [rows]=await this.connections.mysql.execute<RowDataPacket[]>(`SELECT ${ticketFields} FROM learner_feedback f WHERE f.registration_id=?
      ORDER BY f.updated_at DESC,f.id DESC LIMIT 31 OFFSET ?`,[registration,offset]);
    return {items:rows.slice(0,30),nextOffset:rows.length>30?offset+30:undefined};
  }

  async ownerList({search,branch,status,category,offset}:z.infer<typeof ownerQuery>) {
    const reference=search.match(/^(?:RS-)?0*([1-9]\d*)$/i)?.[1] ?? '';
    const [rows]=await this.connections.mysql.execute<RowDataPacket[]>(`SELECT ${ticketFields},${identityFields}
      FROM learner_feedback f JOIN learner_registrations r ON r.id=f.registration_id JOIN branches b ON b.id=r.branch_id
      WHERE TRUE ${branch?'AND r.branch_id=?':''} ${status?'AND f.status=?':''} ${category?'AND f.category=?':''}
      ${search?'AND (LOCATE(?,r.full_name)>0 OR LOCATE(?,f.subject)>0 OR CAST(r.id AS CHAR)=?)':''}
      ORDER BY f.updated_at DESC,f.id DESC LIMIT 31 OFFSET ?`,[...(branch?[branch]:[]),...(status?[status]:[]),...(category?[category]:[]),...(search?[search,search,reference]:[]),offset]);
    return {items:rows.slice(0,30),nextOffset:rows.length>30?offset+30:undefined};
  }

  async detail(id:string,registration?:string) {
    const [[ticket]]=await this.connections.mysql.execute<RowDataPacket[]>(`SELECT ${ticketFields}${registration?'':','+identityFields}
      FROM learner_feedback f JOIN learner_registrations r ON r.id=f.registration_id JOIN branches b ON b.id=r.branch_id
      WHERE f.id=? ${registration?'AND f.registration_id=?':''}`,[id,...(registration?[registration]:[])]);
    if (!ticket) throw new NotFoundException('Feedback not found.');
    const [messages]=await this.connections.mysql.execute<RowDataPacket[]>(`SELECT m.id,m.author,m.body,${sqlTime('m.created_at')} AS createdAt
      FROM learner_feedback_messages m WHERE feedback_id=? ORDER BY m.created_at,m.id`,[id]);
    return {...ticket,messages};
  }

  async create(registration:string,input:z.infer<typeof submission>) {
    await this.transaction(async(db)=>{
      // Serialize submissions for this student and preserve idempotency after a network retry.
      await db.execute('SELECT id FROM learner_registrations WHERE id=? FOR UPDATE',[registration]);
      const [[prior]]=await db.execute<RowDataPacket[]>(`SELECT CAST(f.registration_id AS CHAR) AS registration,f.subject,f.category,f.context_kind AS kind,f.context_id AS contextId,m.body
        FROM learner_feedback f JOIN learner_feedback_messages m ON m.id=f.id WHERE f.id=?`,[input.id]);
      if (prior) {
        if (prior.registration===registration && prior.subject===input.subject && prior.category===input.category && prior.kind===(input.context?.kind??null) && prior.contextId===(input.context?.id??null) && prior.body===input.body) return;
        throw new ConflictException('This feedback submission was already used.');
      }
      const context=input.context && (await this.contexts(registration,input.context.kind,'',input.context.id,db))[0];
      if (input.context && !context) throw new NotFoundException('Choose one of your own learning activities.');
      await db.execute(`INSERT INTO learner_feedback(id,registration_id,category,subject,context_kind,context_id,context_snapshot,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,[input.id,registration,input.category,input.subject,input.context?.kind??null,input.context?.id??null,context?JSON.stringify(context):null]);
      await db.execute(`INSERT INTO learner_feedback_messages(id,feedback_id,author,body,created_at) VALUES (?,?,'student',?,UTC_TIMESTAMP(3))`,[input.id,input.id,input.body]);
    });
    return this.detail(input.id,registration);
  }

  async reply(id:string,input:z.infer<typeof messageSchema>,actor:{registration:string}|{owner:string}) {
    await this.transaction(async(db)=>{
      const [[ticket]]=await db.execute<RowDataPacket[]>(`SELECT status FROM learner_feedback WHERE id=? ${'registration' in actor?'AND registration_id=?':''} FOR UPDATE`,[id,...('registration' in actor?[actor.registration]:[])]);
      if (!ticket) throw new NotFoundException('Feedback not found.');
      const owner='owner' in actor?actor.owner:null;
      const role=owner?'owner':'student';
      const [[prior]]=await db.execute<RowDataPacket[]>('SELECT feedback_id AS ticket,owner_id AS owner,author,body FROM learner_feedback_messages WHERE id=?',[input.id]);
      if (prior) {
        if (prior.ticket===id && prior.owner===owner && prior.author===role && prior.body===input.body) return;
        throw new ConflictException('This reply was already used.');
      }
      await db.execute(`INSERT INTO learner_feedback_messages(id,feedback_id,author,owner_id,body,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(3))`,[input.id,id,role,owner,input.body]);
      await db.execute('UPDATE learner_feedback SET status=?,updated_at=UTC_TIMESTAMP(3) WHERE id=?',[owner?(ticket.status==='Open'?'In review':ticket.status):'Open',id]);
      if (owner) await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at) VALUES (?,'feedback.replied',?,UTC_TIMESTAMP())",[owner,id]);
    });
    return this.detail(id,'registration' in actor?actor.registration:undefined);
  }

  async status(id:string,owner:string,status:z.infer<typeof statuses>) {
    await this.transaction(async(db)=>{
      const [[ticket]]=await db.execute<RowDataPacket[]>('SELECT status FROM learner_feedback WHERE id=? FOR UPDATE',[id]);
      if (!ticket) throw new NotFoundException('Feedback not found.');
      if (ticket.status===status) return;
      await db.execute('UPDATE learner_feedback SET status=?,updated_at=UTC_TIMESTAMP(3) WHERE id=?',[status,id]);
      await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at,details) VALUES (?,'feedback.status_changed',?,UTC_TIMESTAMP(),?)",[owner,id,JSON.stringify({before:ticket.status,after:status})]);
    });
    return this.detail(id);
  }
}

@Controller('student/feedback')
class StudentFeedbackController {
  constructor(private readonly auth:StudentAuth,private readonly feedback:LearnerFeedback) {}
  private async learner(req:IncomingMessage,write=false) { if(write) verifyOrigin(req); return (await this.auth.registration(sessionToken(req,studentCookieName))).id; }
  @Get() @Header('Cache-Control','no-store')
  async list(@Req() req:IncomingMessage,@Query('offset') offset:unknown) { return this.feedback.studentList(await this.learner(req),parse(z.coerce.number().int().min(0).max(100000).default(0),offset)); }
  @Get('activities') @Header('Cache-Control','no-store')
  async activities(@Req() req:IncomingMessage,@Query() query:unknown) { const {kind,search}=parse(contextQuery,query); return this.feedback.contexts(await this.learner(req),kind,search); }
  @Post() @Header('Cache-Control','no-store')
  async create(@Req() req:IncomingMessage,@Body() body:unknown) { return this.feedback.create(await this.learner(req,true),parse(submission,body)); }
  @Get(':id') @Header('Cache-Control','no-store')
  async detail(@Req() req:IncomingMessage,@Param('id') id:unknown) { return this.feedback.detail(parse(z.uuid(),id),await this.learner(req)); }
  @Post(':id/reply') @Header('Cache-Control','no-store')
  async reply(@Req() req:IncomingMessage,@Param('id') id:unknown,@Body() body:unknown) { return this.feedback.reply(parse(z.uuid(),id),parse(messageSchema,body),{registration:await this.learner(req,true)}); }
}

@Controller('staff/feedback')
class OwnerFeedbackController {
  constructor(private readonly auth:StaffAuth,private readonly feedback:LearnerFeedback) {}
  private async owner(req:IncomingMessage,write=false) { if(write) verifyOrigin(req); const actor=await this.auth.getIdentity(sessionToken(req)); if(actor.role!=='owner') throw new ForbiddenException('Only the owner can review student feedback.'); return actor.id; }
  @Get() @Header('Cache-Control','no-store')
  async list(@Req() req:IncomingMessage,@Query() query:unknown) { await this.owner(req); return this.feedback.ownerList(parse(ownerQuery,query)); }
  @Get(':id') @Header('Cache-Control','no-store')
  async detail(@Req() req:IncomingMessage,@Param('id') id:unknown) { await this.owner(req); return this.feedback.detail(parse(z.uuid(),id)); }
  @Post(':id/reply') @Header('Cache-Control','no-store')
  async reply(@Req() req:IncomingMessage,@Param('id') id:unknown,@Body() body:unknown) { return this.feedback.reply(parse(z.uuid(),id),parse(messageSchema,body),{owner:await this.owner(req,true)}); }
  @Post(':id/status') @Header('Cache-Control','no-store')
  async status(@Req() req:IncomingMessage,@Param('id') id:unknown,@Body() body:unknown) { return this.feedback.status(parse(z.uuid(),id),await this.owner(req,true),parse(z.object({status:statuses}).strict(),body).status); }
}

@Module({imports:[StudentModule,StaffModule],controllers:[StudentFeedbackController,OwnerFeedbackController],providers:[LearnerFeedback]})
export class FeedbackModule {}
