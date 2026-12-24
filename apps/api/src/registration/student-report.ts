import { ForbiddenException, Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import PDFDocument from 'pdfkit';
import { DmtRepository } from './dmt-repository';
import { Connections } from '../infrastructure/connections';
import { FleetGps } from '../gps/gps.service';
import { LearningService } from '../learning/learning';
import type { StaffIdentity } from '../staff/repository';

const date = new Intl.DateTimeFormat('en-LK',{timeZone:'Asia/Colombo',dateStyle:'medium',timeStyle:'short'});
const stamp = (value:string|null) => value ? date.format(new Date(value)) : 'Not recorded';

@Injectable()
export class StudentReport {
  constructor(private readonly connections:Connections,private readonly learning:LearningService,private readonly gps:FleetGps,private readonly dmt:DmtRepository) {}

  async download(id:string,actor?:StaffIdentity) {
    const db=this.connections.mysql;
    const [[learner]]=await db.execute<RowDataPacket[]>(`SELECT r.full_name AS name,r.branch_id AS branch,b.name AS branchName,r.vehicle_classes AS classes
      FROM learner_registrations r JOIN branches b ON b.id=r.branch_id WHERE r.id=?`,[id]);
    if(!learner)throw new NotFoundException('Registration not found.');
    if(actor && actor.role!=='owner' && actor.role!=='main_office'){
      if(!actor.branchIds.includes(learner.branch))throw new ForbiddenException('This learner is outside your branch.');
      if(actor.role==='instructor'){
        const [[assigned]]=await db.execute<RowDataPacket[]>(
          'SELECT 1 FROM training_assignments WHERE registration_id=? AND instructor_id=? LIMIT 1',[id,actor.id]);
        if(!assigned)throw new ForbiddenException('This learner is outside your assignments.');
      }
    }
    const [progress,[lessons],[periods],exam]=await Promise.all([
      this.learning.progress(id,true,true),
      db.execute<RowDataPacket[]>(`SELECT bk.id,bk.class_code AS classCode,bk.topics,bk.score,bk.comments,
        a.display_name AS instructor,v.registration_plate AS vehicle,
        DATE_FORMAT(bk.started_at,'%Y-%m-%dT%H:%i:%sZ') AS started,
        DATE_FORMAT(bk.completed_at,'%Y-%m-%dT%H:%i:%sZ') AS ended
        FROM training_bookings bk JOIN training_slots s ON s.id=bk.slot_id JOIN staff_accounts a ON a.id=s.instructor_id
        JOIN fleet_vehicles v ON v.id=bk.vehicle_id WHERE bk.registration_id=? AND bk.completed_at IS NOT NULL ORDER BY bk.completed_at,bk.id`,[id]),
      db.execute<RowDataPacket[]>(`SELECT p.booking_id AS booking,p.topic,p.comments,
        DATE_FORMAT(p.started_at,'%Y-%m-%dT%H:%i:%sZ') AS started,DATE_FORMAT(p.ended_at,'%Y-%m-%dT%H:%i:%sZ') AS ended
        FROM training_driving_periods p JOIN training_bookings b ON b.id=p.booking_id
        WHERE b.registration_id=? AND b.completed_at IS NOT NULL AND p.ended_at IS NOT NULL ORDER BY p.started_at`,[id]),
      this.dmt.get(learner.branch,id),
    ]);
    const document=new PDFDocument({size:'A4',margin:45});
    document.registerFont('Sinhala',require.resolve('@fontsource/noto-sans-sinhala/files/noto-sans-sinhala-sinhala-400-normal.woff'));
    document.registerFont('Tamil',require.resolve('@fontsource/noto-sans-tamil/files/noto-sans-tamil-tamil-400-normal.woff'));
    const reference=`RS-${id.padStart(6,'0')}`;
    void this.render(document,id,reference,learner,progress,lessons,periods,exam.details).catch(error=>document.destroy(error));
    return new StreamableFile(document,{type:'application/pdf',disposition:`attachment; filename="${reference}-training-report.pdf"`});
  }

  private async render(pdf:PDFKit.PDFDocument,id:string,reference:string,learner:RowDataPacket,
    progress:Awaited<ReturnType<LearningService['progress']>>,lessons:RowDataPacket[],periods:RowDataPacket[],exams:Awaited<ReturnType<DmtRepository['get']>>['details']) {
    const heading=(text:string)=>pdf.moveDown().font('Helvetica-Bold').fontSize(15).fillColor('#442883').text(text).font('Helvetica').fontSize(10).fillColor('#242039');
    const line=(text:string)=>{
      const parts=text.split(/([\u0D80-\u0DFF]+|[\u0B80-\u0BFF]+)/u).filter(Boolean);
      parts.forEach((part,index)=>pdf.font(/[\u0D80-\u0DFF]/u.test(part)?'Sinhala':/[\u0B80-\u0BFF]/u.test(part)?'Tamil':'Helvetica')
        .text(part,{lineGap:3,continued:index<parts.length-1}));
    };
    pdf.fontSize(22).fillColor('#442883').text('Student training report');
    pdf.fontSize(10).fillColor('#242039');
    line(`Ruwansiri Driving School | ${reference}`);
    line(`${learner.name} | ${learner.branchName} | Class ${learner.classes}`);
    line(`Generated ${date.format(new Date())} (Sri Lanka time)`);
    const submitted=progress.attempts.filter(row=>row.submittedAt!==null);
    const average=(rows:RowDataPacket[])=>{const scores=rows.filter(row=>row.score!==null).map(row=>Number(row.score));return scores.length?(scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(1):'Not recorded';};
    const minutes=(start:string|null,end:string|null)=>start&&end?Math.max(0,(Date.parse(end)-Date.parse(start))/60_000):0;
    heading('Theory and mock exams');
    line(`${progress.reading.filter(row=>row.readAt).length} materials marked read | ${(progress.reading.reduce((sum,row)=>sum+Number(row.activeSeconds),0)/60).toFixed(1)} estimated active minutes | ${submitted.length} mock submissions | Mean score ${average(submitted)}`);
    const titles=new Map(progress.lectureTitles?.map(row=>[Number(row.id),row.title]));
    for(const row of progress.reading)line(`${titles.get(Number(row.id))??`Material ${row.id}`} | ${(Number(row.activeSeconds)/60).toFixed(1)} min | Read: ${stamp(row.readAt)}`);
    for(const row of progress.attempts)line(`Mock ${row.paperNumber} (${row.medium}) | ${stamp(row.startedAt)} | ${row.submittedAt? `Score ${row.score??'Not recorded'}; ${minutes(row.startedAt,row.submittedAt).toFixed(1)} min`:'In progress'}`);
    heading('Official exam records');
    for(const [name,attempts] of [['Written',exams.written],['Practical',exams.practical]] as const){
      for(const attempt of attempts)line(`${name} | ${attempt.date} | ${attempt.result}${attempt.marks!==undefined?` | Marks ${attempt.marks}`:''}${attempt.reason?` | ${attempt.reason}`:''}`);
    }
    if(exams.retestOn)line(`Recorded retest date: ${exams.retestOn}`);
    if(exams.permitNumber)line(`L permit: ${exams.permitNumber}${exams.permitReceivedOn ? ` | Received ${exams.permitReceivedOn}` : ''}`);
    if(exams.dsrNumber)line(`DSR number: ${exams.dsrNumber}${exams.dsrReceivedOn ? ` | Received ${exams.dsrReceivedOn}` : ''}`);
    if(exams.mtNumber)line(`MT number: ${exams.mtNumber}${exams.mtReceivedOn ? ` | Received ${exams.mtReceivedOn}` : ''}`);
    if(exams.certificateNumber)line(`Certificate: ${exams.certificateNumber}${exams.certificateReceivedOn ? ` | Received ${exams.certificateReceivedOn}` : ''}`);
    if(exams.busCertificateNumber)line(`Bus certificate: ${exams.busCertificateNumber}${exams.busCertificateReceivedOn ? ` | Received ${exams.busCertificateReceivedOn}` : ''}`);
    if(exams.primeMoverCertificateNumber)line(`Prime mover certificate: ${exams.primeMoverCertificateNumber}${exams.primeMoverCertificateReceivedOn ? ` | Received ${exams.primeMoverCertificateReceivedOn}` : ''}`);
    heading('Practical training');
    line(`${lessons.length} completed lessons | ${periods.reduce((sum,row)=>sum+minutes(row.started,row.ended),0).toFixed(1)} individual driving minutes | Mean lesson score ${average(lessons)}`);
    for(const lesson of lessons){
      pdf.moveDown();
      line(`${stamp(lesson.started)} to ${stamp(lesson.ended)} | ${lesson.instructor} | ${lesson.vehicle} | Class ${lesson.classCode}`);
      const topics = Array.isArray(lesson.topics)?lesson.topics:typeof lesson.topics==='string'?JSON.parse(lesson.topics) as string[]:[];
      line(`Topics: ${topics.join(', ')||'Not recorded'} | Score: ${lesson.score??'Not recorded'}`);
      if(lesson.comments)line(`Instructor comments: ${lesson.comments}`);
      for(const period of periods.filter(row=>row.booking===lesson.id))line(`${period.topic} | ${stamp(period.started)} to ${stamp(period.ended)}${period.comments?` | ${period.comments}`:''}`);
      const gps=await this.gps.lessonReport(lesson.id,{student:id}).catch(()=>null);
      if(!gps || !('route' in gps) || !gps.route?.length){line(`GPS route: ${gps?.state??'unavailable'}`);continue;}
      const metric=(value:number|null)=>value===null?'Not recorded':value.toFixed(1);
      line(`GPS | Min / mean / max speed: ${metric(gps.minimumSpeed)} / ${metric(gps.averageSpeed)} / ${metric(gps.maximumSpeed)} km/h | Distance: ${metric(gps.distanceMeters===null?null:gps.distanceMeters/1000)} km`);
      if(pdf.y>pdf.page.height-190)pdf.addPage();
      const all=gps.route.flat(), xs=all.map(point=>point.lng),ys=all.map(point=>point.lat);
      const west=Math.min(...xs),south=Math.min(...ys);
      const longitudeScale=Math.cos((south+Math.max(...ys))/2*Math.PI/180);
      const scale=Math.min(465/Math.max((Math.max(...xs)-west)*longitudeScale,0.00001),110/Math.max(Math.max(...ys)-south,0.00001));
      const x=pdf.page.margins.left+10,y=pdf.y;
      pdf.rect(x-5,y,480,125).fillAndStroke('#f5f1fc','#d4c9e9');
      for(const segment of gps.route){
        segment.forEach((point,index)=>{
          const px=x+(point.lng-west)*longitudeScale*scale,py=y+117-(point.lat-south)*scale;
          if(index===0)pdf.moveTo(px,py);else pdf.lineTo(px,py);
          if(segment.length===1)pdf.circle(px,py,2);
        });
        pdf.lineWidth(1.5).stroke('#6843bb');
      }
      pdf.y=y+135;pdf.fillColor('#242039');
      line(`Recorded route trace | ${gps.samples} GPS samples`);
      const points=gps.route.flat().filter(point=>point.speed!==null);
      if(points.length>1){
        if(pdf.y>pdf.page.height-140)pdf.addPage();
        const chartY=pdf.y,begin=Date.parse(gps.from),duration=Math.max(1,Date.parse(gps.to)-begin);
        const max=Math.max(1,...points.map(point=>point.speed??0));
        pdf.rect(x-5,chartY,480,75).fillAndStroke('#f5f1fc','#d4c9e9');
        for(const segment of gps.route){
          const speeds=segment.filter(point=>point.speed!==null);
          speeds.forEach((point,index)=>{
            const px=x+(Date.parse(point.at)-begin)/duration*465,py=chartY+68-(point.speed??0)/max*58;
            if(index===0)pdf.moveTo(px,py);else pdf.lineTo(px,py);
          });
          pdf.stroke('#6843bb');
        }
        pdf.y=chartY+85;pdf.fillColor('#242039');
        line(`Speed over elapsed driving time | peak ${max.toFixed(1)} km/h`);
      }
    }
    pdf.end();
  }
}
