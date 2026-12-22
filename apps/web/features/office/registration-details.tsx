'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { LocalText, useLocale } from '../localization/locale';

const fields = [
  ['fullName','Full name','text',160], ['initialsName','Name with initials','text',160],
  ['address','Address','text',800], ['personalPhone','Personal phone','tel',28], ['email','Email','email',254],
  ['birthDate','Date of birth','date',10], ['nic','NIC number','text',32], ['nicIssuedOn','NIC issue date','date',10],
  ['occupation','Occupation','text',160], ['officePhone','Office phone','tel',28], ['officeAddress','Office address','text',800],
  ['theoryMedium','Theory medium','select',2], ['registeredOn','Registration date','date',10],
  ['legacyReference','Existing registration reference','text',64], ['referredBy','Referred by','text',160],
  ['passportNumber','Passport number','text',32], ['passportIssuedOn','Passport issue date','date',10],
  ['sex','Sex','sex',20], ['customSex','Custom sex','text',100],
  ['districtWorkplace','District workplace','text',800], ['licenceNumber','Licence number','text',32],
  ['licenceIssuedOn','Licence issue date','date',10], ['licenceClasses','Licence classes','text',120],
] as const;
type Value = string | null;
type Details = { fullName:string; registeredOn:string; vehicleClasses:string; application:Record<string,unknown>; requests:{id:string;status:string;requestedAt:string}[] };
type Review = {id:string;registrationId:string;fullName:string;requestedBy:string;previous:Record<string,Value>;proposed:Record<string,Value>};
const labelFor=(key:string)=>fields.find(([name])=>name===key)?.[1]??key;

export function RegistrationDetails({endpoint,owner,onClose,onSaved}:{endpoint:string;owner:boolean;onClose:()=>void;onSaved:()=>void}) {
  const {t}=useLocale();
  const [data,setData]=useState<Details>();
  const [editing,setEditing]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function load(){setData(await apiRequest<Details>(endpoint+'/details'));}
  useEffect(()=>{void apiRequest<Details>(endpoint+'/details').then(setData).catch(e=>setError(e.message));},[endpoint]);
  const values:Record<string,unknown>={...data?.application,fullName:data?.fullName,registeredOn:data?.registeredOn};
  async function save(form:FormData){
    const patch:Record<string,Value>={};
    for(const [key] of fields){
      const old=String(values[key]??'');
      const next=String(form.get(key)??'').trim();
      if(next!==old) patch[key]=next || null;
    }
    if(!Object.keys(patch).length){setEditing(false);return;}
    setBusy(true);setError('');
    try{
      const response=await apiRequest<{status:string}>(endpoint+'/details',{body:patch});
      setNotice(response.status==='pending'?'Change request submitted for admin approval.':'Registration updated.');
      await load();setEditing(false);onSaved();
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <section className="card office-section office-form">
    <div className="section-heading"><h2><LocalText text="Student details" /></h2><button className="dmt-secondary" onClick={onClose}><LocalText text="Back to registrations" /></button></div>
    {error&&<p className="staff-error" role="alert">{t(error)}</p>}
    {notice&&<p role="status">{t(notice)}</p>}
    {data&&<>
      <p>{data.fullName} · {data.registeredOn} · {data.vehicleClasses}</p>
      {editing?<form className="office-form" onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
        <div className="office-fields">{fields.map(([key,label,type,max])=><label className="office-field" key={key}><span>{t(label)}</span>
          {type==='select'?<select name={key} defaultValue={String(values[key]??'')}><option value="">—</option><option value="si">සිංහල</option><option value="en">English</option><option value="ta">தமிழ்</option></select>:type==='sex'?<select name={key} defaultValue={String(values[key]??'')}><option value="">—</option>{['Female','Male','Other','Custom','Prefer not to say'].map(value=><option key={value} value={value}>{t(value)}</option>)}</select>:
            <input name={key} type={type} maxLength={max} defaultValue={String(values[key]??'')} />}</label>)}</div>
        <div className="registration-row-actions"><button className="button-primary" disabled={busy}><LocalText text={owner?'Save changes':'Submit for admin approval'} /></button><button type="button" className="dmt-secondary" onClick={()=>setEditing(false)}><LocalText text="Cancel" /></button></div>
      </form>:<>
        <dl className="detail-facts">{fields.map(([key,label])=><div key={key}><dt>{t(label)}</dt><dd>{String(values[key]??'—')}</dd></div>)}
          {Object.entries(data.application).filter(([key,value])=>!fields.some(([name])=>name===key)&&key!=='pricing'&&['string','boolean','number'].includes(typeof value)).map(([key,value])=><div key={key}><dt>{t(key.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase()))}</dt><dd>{String(value)}</dd></div>)}</dl>
        <button className="button-primary" onClick={()=>setEditing(true)}><LocalText text={owner?'Edit details':'Request changes'} /></button>
        {owner&&<button className="dmt-secondary" disabled={busy} onClick={async()=>{if(!window.confirm(t('Delete this unused registration?')))return;setBusy(true);try{await apiRequest(endpoint+'/delete',{method:'POST'});onSaved();onClose();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><LocalText text="Delete registration" /></button>}
      </>}
      {data.requests.length>0&&<><h3><LocalText text="Change request history" /></h3>{data.requests.map(request=><p key={request.id}>{t(request.status)} · {new Date(request.requestedAt).toLocaleDateString()}</p>)}</>}
    </>}
  </section>;
}

export function RegistrationReviews({endpoint,onClose,onSaved}:{endpoint:string;onClose:()=>void;onSaved:()=>void}){
  const {t}=useLocale();
  const [items,setItems]=useState<Review[]>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{void apiRequest<Review[]>(endpoint).then(setItems).catch(e=>setError(e.message));},[endpoint]);
  async function review(id:string,approve:boolean){
    setBusy(true);setError('');
    try{await apiRequest(endpoint+'/'+id,{body:{approve}});setItems(await apiRequest<Review[]>(endpoint));onSaved();}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <section className="card office-section office-form"><div className="section-heading"><h2><LocalText text="Student change approvals" /></h2><button className="dmt-secondary" onClick={onClose}><LocalText text="Back to registrations" /></button></div>
    {error&&<p role="alert" className="staff-error">{t(error)}</p>}
    {items?.length===0&&<p><LocalText text="No pending change requests." /></p>}
    {items?.map(item=><article className="card office-section" key={item.id}><h3>{item.fullName} · {item.requestedBy}</h3>
      <dl className="detail-facts">{Object.entries(item.proposed).map(([key,value])=><div key={key}><dt>{t(labelFor(key))}</dt><dd>{item.previous[key]??'—'} → {value??'—'}</dd></div>)}</dl>
      <div className="registration-row-actions"><button className="button-primary" disabled={busy} onClick={()=>void review(item.id,true)}><LocalText text="Approve" /></button><button className="dmt-secondary" disabled={busy} onClick={()=>void review(item.id,false)}><LocalText text="Reject" /></button></div>
    </article>)}</section>;
}
