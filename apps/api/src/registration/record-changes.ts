import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { sriLankanMobile } from '../messaging/textlk';
import { recordOwnerContactEdit } from '../auth/contact-history';
import type { StaffIdentity } from '../staff/repository';

const text = (max: number) => z.string().trim().min(1).max(max);
const date = z.iso.date().refine(value=>value>='1900-01-01');
export const registrationChanges = z.object({
  fullName: text(160), initialsName: text(160), address: text(800),
  personalPhone: z.string().trim().max(28).refine(value => Boolean(sriLankanMobile(value)), 'Enter a valid Sri Lankan mobile number.'),
  email: z.email().max(254), birthDate: date, nic: text(32),
  nicIssuedOn: date.nullable(), occupation: text(160), registeredOn:date,
  legacyReference:text(64).nullable(), referredBy:text(160).nullable(),
  passportNumber:text(32).nullable(), passportIssuedOn:date.nullable(),
  sex:z.enum(['Female','Male','Other','Custom','Prefer not to say']), customSex:text(100).nullable(),
  districtWorkplace:text(800).nullable(), licenceNumber:text(32).nullable(),
  licenceIssuedOn:date.nullable(), licenceClasses:text(120).nullable(),
  officePhone: text(28).nullable(), officeAddress: text(800).nullable(),
  theoryMedium: z.enum(['si','en','ta']),
}).partial().strict().refine(value => Object.keys(value).length > 0, 'Enter at least one change.');
type Changes = z.infer<typeof registrationChanges>;
type RecordRow = RowDataPacket & { fullName:string; branchId:string; registeredOn:string; vehicleClasses:string; application:Record<string,unknown>|string; cardIssuedAt:string|null; mobile:string|null };
type RequestRow = RowDataPacket & { id:string; registrationId:string; previous:Changes|string; proposed:Changes|string; status:string };
const json = <T>(value:T|string):T => typeof value === 'string' ? JSON.parse(value) as T : value;

@Injectable()
export class RegistrationChanges {
  constructor(private readonly connections:Connections) {}

  private async transaction<T>(action:(db:PoolConnection)=>Promise<T>) {
    const db=await this.connections.mysql.getConnection();
    try { await db.beginTransaction(); const result=await action(db); await db.commit(); return result; }
    catch(error) { await db.rollback(); if((error as {code?:string}).code==='ER_DUP_ENTRY') throw new ConflictException('This mobile number is already used by another student account.'); throw error; }
    finally { db.release(); }
  }

  private async row(db:Pick<PoolConnection,'execute'>, id:string, branch?:string, lock=false) {
    const [[row]]=await db.execute<RecordRow[]>(`SELECT r.full_name AS fullName,r.branch_id AS branchId,
      DATE_FORMAT(r.registered_on,'%Y-%m-%d') AS registeredOn,r.vehicle_classes AS vehicleClasses,r.application,
      r.card_issued_at AS cardIssuedAt,(SELECT mobile FROM student_accounts WHERE registration_id=r.id) AS mobile
      FROM learner_registrations r WHERE r.id=? AND (? IS NULL OR r.branch_id=?) ${lock?'FOR UPDATE':''}`,[id,branch??null,branch??null]);
    if(!row) throw new NotFoundException('Registration not found.');
    return {...row,application:json<Record<string,unknown>>(row.application)};
  }

  private authorize(actor:StaffIdentity, branch:string) {
    if(actor.role !== 'owner' && actor.role !== 'main_office' && (actor.role !== 'front_desk' || !actor.branchIds.includes(branch))) throw new ForbiddenException('Student management access is required.');
  }

  async read(actor:StaffIdentity,branch:string,id:string) {
    this.authorize(actor,branch);
    const row=await this.row(this.connections.mysql,id,branch);
    const [requests]=await this.connections.mysql.execute<RowDataPacket[]>(`SELECT id,status,requested_at AS requestedAt,reviewed_at AS reviewedAt
      FROM learner_registration_changes WHERE registration_id=? ORDER BY requested_at DESC LIMIT 30`,[id]);
    return {...row,requests};
  }

  private snapshot(row:Awaited<ReturnType<RegistrationChanges['row']>>, changes:Changes) {
    const values:Record<string,unknown>={...row.application,fullName:row.fullName,registeredOn:row.registeredOn};
    return Object.fromEntries(Object.keys(changes).map(key=>[key,values[key]??null]));
  }

  private validate(row:Awaited<ReturnType<RegistrationChanges['row']>>,changes:Changes) {
    const values:Record<string,unknown>={...row.application,...changes};
    const registeredOn=changes.registeredOn??row.registeredOn;
    if(typeof values.birthDate==='string' && values.birthDate>registeredOn) throw new BadRequestException('Date of birth must be on or before registration.');
    if(typeof values.signedOn==='string' && (values.signedOn>registeredOn || (typeof values.birthDate==='string' && values.signedOn<values.birthDate))) throw new BadRequestException('Signature date must be between birth and registration.');
    if(('passportNumber' in changes || 'passportIssuedOn' in changes) && Boolean(values.passportNumber)!==Boolean(values.passportIssuedOn)) throw new BadRequestException('Provide both passport number and issue date when applicable.');
    if(('sex' in changes || 'customSex' in changes) && (values.sex==='Custom')!==Boolean(values.customSex)) throw new BadRequestException('Enter a value only when Custom is selected.');
  }

  private async apply(db:PoolConnection,id:string,row:Awaited<ReturnType<RegistrationChanges['row']>>,changes:Changes,owner:string) {
    this.validate(row,changes);
    const {fullName,registeredOn,...application}=changes;
    const updated={...row.application,...application};
    await db.execute('UPDATE learner_registrations SET full_name=?,registered_on=?,application=? WHERE id=?',[fullName??row.fullName,registeredOn??row.registeredOn,JSON.stringify(updated),id]);
    if(changes.email) await recordOwnerContactEdit(db,'student',id,'email',typeof row.application.email==='string'?row.application.email:null,changes.email,owner);
    if(changes.personalPhone && row.mobile) {
      const mobile=sriLankanMobile(changes.personalPhone)!;
      if(mobile!==row.mobile) {
        await db.execute('UPDATE student_accounts SET mobile=? WHERE registration_id=?',[mobile,id]);
        await db.execute('DELETE FROM student_sessions WHERE registration_id=?',[id]);
        await recordOwnerContactEdit(db,'student',id,'mobile',row.mobile,mobile,owner);
      }
    }
    await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at) VALUES (?,'registration.updated',?,UTC_TIMESTAMP())",[owner,id]);
  }

  async submit(actor:StaffIdentity,id:string,changes:Changes,branch?:string) {
    return this.transaction(async db=>{
      const row=await this.row(db,id,branch,true);
      this.authorize(actor,row.branchId);
      this.validate(row,changes);
      const previous=this.snapshot(row,changes);
      if(isDeepStrictEqual(previous,changes)) return {status:'unchanged'};
      if(actor.role==='owner') {
        await this.apply(db,id,row,changes,actor.id);
        await db.execute(`INSERT INTO learner_registration_changes(id,registration_id,branch_id,requested_by,requested_at,previous_values,proposed_values,status,reviewed_by,reviewed_at)
          VALUES (?,?,?,?,UTC_TIMESTAMP(),?,?,'approved',?,UTC_TIMESTAMP())`,[randomUUID(),id,row.branchId,actor.id,JSON.stringify(previous),JSON.stringify(changes),actor.id]);
        return {status:'approved'};
      }
      const [[pending]]=await db.execute<RowDataPacket[]>("SELECT id FROM learner_registration_changes WHERE registration_id=? AND status='pending' LIMIT 1",[id]);
      if(pending) throw new ConflictException('A change request is already awaiting admin approval.');
      const requestId=randomUUID();
      await db.execute(`INSERT INTO learner_registration_changes(id,registration_id,branch_id,requested_by,requested_at,previous_values,proposed_values)
        VALUES (?,?,?,?,UTC_TIMESTAMP(),?,?)`,[requestId,id,row.branchId,actor.id,JSON.stringify(previous),JSON.stringify(changes)]);
      return {id:requestId,status:'pending'};
    });
  }

  async pending(actor:StaffIdentity,branch:string) {
    if(actor.role!=='owner') throw new ForbiddenException('Owner approval is required.');
    const [rows]=await this.connections.mysql.execute<RowDataPacket[]>(`SELECT c.id,CAST(c.registration_id AS CHAR) AS registrationId,
      r.full_name AS fullName,s.display_name AS requestedBy,c.requested_at AS requestedAt,c.previous_values AS previous,c.proposed_values AS proposed
      FROM learner_registration_changes c JOIN learner_registrations r ON r.id=c.registration_id JOIN staff_accounts s ON s.id=c.requested_by
      WHERE c.branch_id=? AND c.status='pending' ORDER BY c.requested_at LIMIT 100`,[branch]);
    return rows.map(row=>({...row,previous:json(row.previous),proposed:json(row.proposed)}));
  }

  async review(actor:StaffIdentity,branch:string,requestId:string,approve:boolean) {
    if(actor.role!=='owner') throw new ForbiddenException('Owner approval is required.');
    return this.transaction(async db=>{
      const [[target]]=await db.execute<RequestRow[]>('SELECT CAST(registration_id AS CHAR) AS registrationId FROM learner_registration_changes WHERE id=? AND branch_id=?',[requestId,branch]);
      if(!target) throw new NotFoundException('Change request not found.');
      const row=await this.row(db,target.registrationId,branch,true);
      const [[request]]=await db.execute<RequestRow[]>(`SELECT id,status,previous_values AS previous,proposed_values AS proposed FROM learner_registration_changes WHERE id=? FOR UPDATE`,[requestId]);
      if(request.status!=='pending') throw new ConflictException('This request has already been reviewed.');
      if(approve) {
        const proposed=registrationChanges.parse(json(request.proposed));
        if(!isDeepStrictEqual(this.snapshot(row,proposed),json(request.previous))) throw new ConflictException('The registration changed. Reject this request and submit a new one.');
        await this.apply(db,target.registrationId,row,proposed,actor.id);
      }
      const status=approve?'approved':'rejected';
      await db.execute('UPDATE learner_registration_changes SET status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP() WHERE id=?',[status,actor.id,requestId]);
      return {status};
    });
  }

  async remove(actor:StaffIdentity,branch:string,id:string) {
    if(actor.role!=='owner') throw new ForbiddenException('Only an owner can delete a registration.');
    return this.transaction(async db=>{
      const row=await this.row(db,id,branch,true);
      if(row.cardIssuedAt || row.mobile) throw new ConflictException('This registration has an issued card or student account and must be retained.');
      const [[pending]]=await db.execute<RowDataPacket[]>("SELECT id FROM learner_registration_changes WHERE registration_id=? LIMIT 1",[id]);
      if(pending) throw new ConflictException('This registration has change history and must be retained.');
      const [[delivery]]=await db.execute<RowDataPacket[]>("SELECT id FROM sms_outbox WHERE registration_id=? AND status IN ('sending','accepted','unknown') LIMIT 1 FOR UPDATE",[id]);
      if(delivery) throw new ConflictException('This registration has SMS history and must be retained.');
      await db.execute("UPDATE sms_outbox SET status='skipped' WHERE registration_id=? AND status='pending'",[id]);
      try { await db.execute('DELETE FROM learner_registrations WHERE id=?',[id]); }
      catch(error) {
        if((error as {code?:string}).code==='ER_ROW_IS_REFERENCED_2') throw new ConflictException('This registration has linked records and must be retained.');
        throw error;
      }
      await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at) VALUES (?,'registration.deleted',?,UTC_TIMESTAMP())",[actor.id,id]);
      return {deleted:true};
    });
  }
}
