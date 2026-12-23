'use client';
import { useState } from 'react';
import { LocalText, useLocale } from '../localization/locale';
import { LessonTelemetry } from '../gps/report';
import { type Booking, type TopicGroup, slotTime } from './training-data';

export function DrivingHistory({booking,student=false}:{booking:Booking;student?:boolean}) {
  const periods=booking.periods??[];
  const completed=periods.filter(period=>period.endedAt);
  const duration=(items:typeof completed)=>items.reduce((sum,period)=>sum+(Date.parse(period.endedAt!)-Date.parse(period.startedAt))/60000,0);
  const minutes=duration(completed);
  const topics=[...new Set(completed.map(period=>period.topic))];
  return <section className="driving-history">
    {!completed.length ? <p><LocalText text="No individual driving periods recorded."/></p> : <>
      <p><LocalText text="Total individual driving time"/> · {minutes.toFixed(1)} min</p>
      <LessonTelemetry id={booking.id} student={student}/>
      {topics.map(topic=>{
        const turns=completed.filter(period=>period.topic===topic);
        return <details key={topic} className="practical-feedback">
          <summary><span><LocalText text={topic}/></span><strong>{duration(turns).toFixed(1)} min</strong></summary>
          <LessonTelemetry id={booking.id} student={student} topic={topic}/>
          {turns.map(period=><div key={period.id}>
            <p>{slotTime(period.startedAt)} – {slotTime(period.endedAt!)}</p>
            {period.comments&&<p>{period.comments}</p>}
            {turns.length>1&&<LessonTelemetry id={booking.id} student={student} period={period.id}/>}
          </div>)}
        </details>;
      })}
    </>}
  </section>;
}

export function TopicOptions({topics,groups}:{topics:string[];groups?:TopicGroup[]}) {
  const {t}=useLocale();
  return <>{groups ? groups.map(group=>group.children.length ?
    <optgroup key={group.id} label={t(group.title)}>{group.children.map(child=><option key={child.id} value={child.label}>{t(child.title)}</option>)}</optgroup> :
    <option key={group.id} value={group.title}>{t(group.title)}</option>) : topics.map(topic=><option key={topic} value={topic}>{t(topic)}</option>)}</>;
}

export function LiveDriving({booking,topics,groups,busy,blocked,onAction}:{booking:Booking;topics:string[];groups?:TopicGroup[];busy:boolean;blocked:boolean;onAction:(body:unknown)=>void}) {
  const {t}=useLocale();
  const [topic,setTopic]=useState('');
  const [comments,setComments]=useState('');
  const [score,setScore]=useState('');
  const [feedback,setFeedback]=useState('');
  const periods=booking.periods??[];
  const active=periods.find(period=>!period.endedAt);
  return <div className="training-stack">
    {active ? <>
      <strong><LocalText text="Driving now"/> · <LocalText text={active.topic}/> · {slotTime(active.startedAt)}</strong>
      <label><LocalText text="Lesson comments"/><textarea value={comments} maxLength={500} onChange={event=>setComments(event.target.value)}/></label>
      <button type="button" className="button-primary" disabled={busy} onClick={()=>onAction({action:'stop',id:active.id,comments})}><LocalText text="Stop driving / instructor transfer"/></button>
    </> : <>
      <label className="office-field"><span><LocalText text="Driving lesson"/></span><select value={topic} onChange={event=>setTopic(event.target.value)}><option value="">{t("Select topic")}</option><TopicOptions topics={topics} groups={groups}/></select></label>
      <button type="button" className="button-primary" disabled={busy||blocked||!topic} onClick={()=>{setComments('');onAction({action:'start',id:crypto.randomUUID(),topic});}}><LocalText text="Start driving"/></button>
      {blocked&&<p role="status"><LocalText text="Stop the current driver before starting this student."/></p>}
      {periods.length>0&&<details><summary><LocalText text="Finish training and save feedback"/></summary>
        <form className="training-stack" onSubmit={event=>{event.preventDefault();onAction({action:'finish',score:score===''?null:Number(score),comments:feedback});}}>
          <label className="office-field"><span><LocalText text="Score (optional)"/></span><input type="number" min={0} max={100} value={score} onChange={event=>setScore(event.target.value)}/></label>
          <label className="office-field"><span><LocalText text="Overall comments"/></span><textarea maxLength={500} value={feedback} onChange={event=>setFeedback(event.target.value)}/></label>
          <button className="button-primary" disabled={busy}><LocalText text="Complete session"/></button>
        </form>
      </details>}
    </>}
    {periods.filter(period=>period.endedAt).map(period=><p key={period.id}><LocalText text={period.topic}/> · {slotTime(period.startedAt)} – {slotTime(period.endedAt!)}</p>)}
  </div>;
}
