import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PoolConnection,RowDataPacket } from 'mysql2/promise';
import sharp from 'sharp';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { learnerNotice } from '../messaging/learner-notices';
import { customDmtUpdate } from '../messaging/sms-templates';

export const dmtEvidenceSchema=z.array(z.string().min(4).max(80_000).regex(/^[A-Za-z0-9+/]+={0,2}$/)).max(3).optional();
export const customDmtSchema=z.object({id:z.uuid(),title:z.string().trim().min(1).max(160),date:z.iso.date(),notes:z.string().trim().max(1500),
  marks:z.number().min(0).max(100).nullable(),notifyStudent:z.boolean(),evidence:dmtEvidenceSchema}).strict();

export async function normalizedEvidence(encoded:string[]=[]){
  try{return await Promise.all(encoded.map(async value=>{
    const bytes=Buffer.from(value,'base64');if(bytes.toString('base64')!==value)throw new Error('Invalid encoding');
    const photo=sharp(bytes,{limitInputPixels:2_000_000,failOn:'warning'});if((await photo.metadata()).format!=='jpeg')throw new Error('Invalid format');
    const jpeg=await photo.jpeg({quality:75}).toBuffer();if(jpeg.length>65_000)throw new Error('Too large');return jpeg;
  }));}catch{throw new BadRequestException('Attach clear photos or scans of the DMT evidence.');}
}

export async function recordDmtUpdate(db:PoolConnection,input:{id?:string;registration:string;kind:'exam'|'case'|'custom';revision:number|null;title:string;details:unknown;notify:boolean;actor:string;images:Buffer[]}){
  const id=input.id??randomUUID();
  await db.execute(`INSERT INTO learner_dmt_updates(id,registration_id,kind,revision,title,details,notify_student,recorded_by,recorded_at)
    VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3))`,[id,input.registration,input.kind,input.revision,input.title,JSON.stringify(input.details),input.notify,input.actor]);
  for(const [index,jpeg] of input.images.entries())await db.execute('INSERT INTO learner_dmt_update_evidence(update_id,page,jpeg) VALUES (?,?,?)',[id,index+1,jpeg]);
  await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at) VALUES (?,'dmt.update_recorded',?,UTC_TIMESTAMP())",[input.actor,id]);
}

@Injectable()
export class DmtUpdates {
  constructor(private readonly connections:Connections){}
  async list(branch:string,registration:string){
    const [rows]=await this.connections.mysql.execute<RowDataPacket[]>(`SELECT u.id,u.kind,u.revision,u.title,u.details,u.notify_student AS notifyStudent,
      a.display_name AS recordedBy,DATE_FORMAT(u.recorded_at,'%Y-%m-%dT%H:%i:%sZ') AS recordedAt,
      (SELECT COUNT(*) FROM learner_dmt_update_evidence e WHERE e.update_id=u.id) AS pages
      FROM learner_dmt_updates u JOIN learner_registrations r ON r.id=u.registration_id JOIN staff_accounts a ON a.id=u.recorded_by
      WHERE r.branch_id=? AND r.id=? ORDER BY u.recorded_at DESC,u.id DESC`,[branch,registration]);
    return rows.map(row => ({ ...row, details: typeof row.details === 'string' ? JSON.parse(row.details) : row.details }));
  }
  async page(branch:string,registration:string,id:string,page:number){
    const [[row]]=await this.connections.mysql.execute<(RowDataPacket&{jpeg:Buffer})[]>(`SELECT e.jpeg FROM learner_dmt_update_evidence e
      JOIN learner_dmt_updates u ON u.id=e.update_id JOIN learner_registrations r ON r.id=u.registration_id
      WHERE r.id=? AND r.branch_id=? AND u.id=? AND e.page=?`,[registration,branch,id,page]);
    if(!row)throw new NotFoundException('DMT evidence not found.');return {jpeg:row.jpeg.toString('base64')};
  }
  async custom(branch:string,registration:string,actor:string,input:z.infer<typeof customDmtSchema>){
    const images=await normalizedEvidence(input.evidence);const db=await this.connections.mysql.getConnection();
    try{await db.beginTransaction();const [[learner]]=await db.execute<RowDataPacket[]>('SELECT id FROM learner_registrations WHERE id=? AND branch_id=? FOR UPDATE',[registration,branch]);
      if(!learner)throw new NotFoundException('Registration not found');
      const [[existing]]=await db.execute<RowDataPacket[]>('SELECT id,CAST(registration_id AS CHAR) AS registration,title,kind,details,notify_student AS notify,recorded_by AS actor FROM learner_dmt_updates WHERE id=?',[input.id]);
      const details={date:input.date,notes:input.notes,marks:input.marks};
      if(existing){const [priorImages]=await db.execute<(RowDataPacket&{jpeg:Buffer})[]>('SELECT jpeg FROM learner_dmt_update_evidence WHERE update_id=? ORDER BY page',[input.id]);
        if(existing.registration!==registration||existing.kind!=='custom'||existing.actor!==actor||existing.title!==input.title||Boolean(existing.notify)!==input.notifyStudent||existing.details.date!==details.date||existing.details.notes!==details.notes||existing.details.marks!==details.marks||priorImages.length!==images.length||priorImages.some((row,index)=>!row.jpeg.equals(images[index])))throw new ConflictException('This DMT submission was already used.');
      }else{await recordDmtUpdate(db,{id:input.id,registration,kind:'custom',revision:null,title:input.title,details,notify:input.notifyStudent,actor,images});
        if(input.notifyStudent)await learnerNotice(db,registration,'dmt_custom',`dmt-custom:${input.id}`,customDmtUpdate(input.title,input.date,input.marks));
      }
      await db.commit();return {id:input.id};
    }catch(error){await db.rollback();throw error;}finally{db.release();}
  }
}
