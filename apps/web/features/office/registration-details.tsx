'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { lkr, type Catalog } from '../pricing/catalog';
import { PackagePicker } from './package-picker';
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
type Value = string | boolean | string[] | {id:string;revision:number;discountRequested:boolean} | null;
type Branch = {id:string;name:string};
const flags = [['outOfDistrict','Out-of-district learner'],['hasLicence','Already holds a licence'],
  ['requiresGs','Grama Niladhari certificate required'],['requiresServiceLetter','Service letter required']] as const;
export type RegistrationDetailData = { fullName:string; branchId:string; mobile?:string|null; registeredOn:string; vehicleClasses:string; application:Record<string,unknown>; requests:{id:string;status:string;requestedAt:string}[] };
type Review = {id:string;registrationId:string;fullName:string;requestedBy:string;previous:Record<string,Value>;proposed:Record<string,Value>};
const labelFor=(key:string)=>fields.find(([name])=>name===key)?.[1]??({branchId:'Registration branch',vehicleClasses:'Vehicle classes',trainingPackage:'Training package'} as Record<string,string>)[key]??flags.find(([name])=>name===key)?.[1]??key;

export function RegistrationDetails({endpoint,branches,owner,canDelete=owner,startEditing=false,onClose,onSaved}:{
  endpoint:string; branches:Branch[]; owner:boolean; canDelete?:boolean; startEditing?:boolean; onClose:()=>void;onSaved:(updated?:RegistrationDetailData)=>void;
}) {
  const {t}=useLocale();
  const [data,setData]=useState<RegistrationDetailData>();
  const [currentEndpoint,setCurrentEndpoint]=useState(endpoint);
  const [editing,setEditing]=useState(startEditing);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [targetBranch,setTargetBranch]=useState('');
  const [catalog,setCatalog]=useState<Catalog>();
  const [packageId,setPackageId]=useState('');
  const [discount,setDiscount]=useState(false);
  const currentClasses=data?.vehicleClasses.split(/[+,;/]/).map(code=>code.trim()).filter(Boolean) ?? [];
  const classOptions=[...new Map([
    ...currentClasses.map(code=>({code,label:code,active:false})),...(catalog?.vehicleClasses ?? []),
  ].map(item=>[item.code,item])).values()].filter(item=>item.active || currentClasses.includes(item.code));
  const selectedPackage=catalog?.packages.find(item=>item.id===packageId && item.available);
  useEffect(()=>{
    const controller=new AbortController();
    void apiRequest<RegistrationDetailData>(currentEndpoint+'/details',undefined,controller.signal).then(value=>{
      if(!controller.signal.aborted){setData(value);setTargetBranch(value.branchId);}
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[currentEndpoint]);
  useEffect(()=>{
    if(!editing || !targetBranch) return;
    const controller=new AbortController();
    void apiRequest<Catalog>(`/pricing?branch=${encodeURIComponent(targetBranch)}`,undefined,controller.signal)
      .then(value=>{if(!controller.signal.aborted)setCatalog(value);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[editing,targetBranch]);
  const values:Record<string,unknown>={...data?.application,personalPhone:data?.application.personalPhone ?? data?.mobile,fullName:data?.fullName,registeredOn:data?.registeredOn};
  async function save(form:FormData){
    const patch:Record<string,Value>={};
    for(const [key] of fields){
      const old=String(values[key]??'');
      const next=String(form.get(key)??'').trim();
      if(next!==old) patch[key]=next || null;
    }
    if(!data) return;
    for (const [key] of flags) {
      const next=form.get(key)==='on';
      if(next!==Boolean(values[key])) patch[key]=next;
    }
    if(targetBranch!==data.branchId) patch.branchId=targetBranch;
    if(selectedPackage) patch.trainingPackage={id:selectedPackage.id,revision:selectedPackage.revision,discountRequested:discount};
    else if (!data.application.pricing && catalog) {
      const selected=form.getAll('vehicleClasses').map(String);
      if(currentClasses.length!==selected.length || currentClasses.some(code=>!selected.includes(code))) {
        if(!selected.length){setError('Select at least one vehicle class.');return;}
        patch.vehicleClasses=selected;
      }
    }
    if(!Object.keys(patch).length){setEditing(false);return;}
    setBusy(true);setError('');
    try{
      const response=await apiRequest<{status:string;branchId:string}>(currentEndpoint+'/details',{body:patch});
      setNotice(response.status==='pending'?'Change request submitted for admin approval.':'Registration updated.');
      const address=currentEndpoint.replace(/^(\/branches\/)[^/]+/,`$1${response.branchId}`);
      const updated=await apiRequest<RegistrationDetailData>(address+'/details');
      setCurrentEndpoint(address);setData(updated);setTargetBranch(updated.branchId);
      setEditing(false);setPackageId('');setDiscount(false);onSaved(updated);
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <section className="card office-section office-form">
    <div className="section-heading"><h2><LocalText text="Student details" /></h2><button className="dmt-secondary" onClick={onClose}><LocalText text="Back to students" /></button></div>
    {error&&<p className="staff-error" role="alert">{t(error)}</p>}
    {notice&&<p role="status">{t(notice)}</p>}
    {data&&<>
      <p>{data.fullName} · {branches.find(branch=>branch.id===data.branchId)?.name} · {data.registeredOn} · {data.vehicleClasses}</p>
      {editing?<form className="office-form" onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
        <div className="office-fields">{fields.map(([key,label,type,max])=><label className="office-field" key={key}><span>{t(label)}</span>
          {type==='select'?<select name={key} defaultValue={String(values[key]??'')}><option value="">—</option><option value="si">සිංහල</option><option value="en">English</option><option value="ta">தமிழ்</option></select>:type==='sex'?<select name={key} defaultValue={String(values[key]??'')}><option value="">—</option>{['Female','Male','Other','Custom','Prefer not to say'].map(value=><option key={value} value={value}>{t(value)}</option>)}</select>:
            <input name={key} type={type} maxLength={max} defaultValue={String(values[key]??'')} />}</label>)}</div>
        <fieldset className="office-section">
          <legend>{t('Registration branch and vehicle classes')}</legend>
          <label className="office-field"><span>{t('Registration branch')}</span>
            <select aria-label={t('Registration branch')} value={targetBranch} disabled={busy || branches.length<2} onChange={event=>{
              setTargetBranch(event.target.value);setCatalog(undefined);setPackageId('');setDiscount(false);
            }}>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>
          </label>
          {targetBranch!==data.branchId && <p><LocalText text="After transfer, assign the learner an instructor and vehicle at the new branch." /></p>}
          <p>{t('Current vehicle classes')}: {data.vehicleClasses}</p>
          {Boolean(data.application.pricing) && <p><LocalText text="To change the classes on a priced registration, select a replacement training package." /></p>}
          {catalog && <>
            <PackagePicker catalog={catalog} selected={selectedPackage} invalid={false} onSelect={id=>{setPackageId(id);setDiscount(false);}} />
            {selectedPackage && <>
              {selectedPackage.discount>0 && <label className="office-check"><input type="checkbox" checked={discount} onChange={event=>setDiscount(event.target.checked)} /><LocalText text="Apply listed discount" /></label>}
              <p>{t('New package total')}: {lkr(selectedPackage.trainingCharge+selectedPackage.governmentCharge-(discount?selectedPackage.discount:0))}</p>
              <button type="button" className="dmt-secondary" onClick={()=>{setPackageId('');setDiscount(false);}}><LocalText text="Keep current package" /></button>
            </>}
            {!selectedPackage && !data.application.pricing && <fieldset className="staff-branches">
              <legend>{t('Vehicle classes')}</legend>
              {classOptions.map(item=><label key={item.code} className="office-check"><input type="checkbox" name="vehicleClasses" value={item.code}
                  defaultChecked={currentClasses.includes(item.code)} /> {item.code}: {item.label}</label>)}
            </fieldset>}
          </>}
        </fieldset>
        <fieldset className="staff-branches"><legend>{t('Registration requirements')}</legend>
          {flags.map(([key,label])=><label key={key} className="office-check"><input type="checkbox" name={key} defaultChecked={Boolean(values[key])} /> {t(label)}</label>)}
        </fieldset>
        <div className="registration-row-actions"><button className="button-primary" disabled={busy}><LocalText text={owner?'Save changes':'Submit for admin approval'} /></button><button type="button" className="dmt-secondary" onClick={()=>{setEditing(false);setTargetBranch(data.branchId);setPackageId('');setDiscount(false);}}><LocalText text="Cancel" /></button></div>
      </form>:<>
        <dl className="detail-facts">{fields.map(([key,label])=><div key={key}><dt>{t(label)}</dt><dd>{String(values[key]??'—')}</dd></div>)}
          {Object.entries(data.application).filter(([key,value])=>!fields.some(([name])=>name===key)&&key!=='pricing'&&['string','boolean','number'].includes(typeof value)).map(([key,value])=><div key={key}><dt>{t(key.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase()))}</dt><dd>{String(value)}</dd></div>)}</dl>
        <button className="button-primary" onClick={()=>setEditing(true)}><LocalText text={owner?'Edit details':'Request changes'} /></button>
        {canDelete&&<button className="dmt-secondary" disabled={busy} onClick={async()=>{if(!window.confirm(t('Delete this unused registration?')))return;setBusy(true);try{await apiRequest(currentEndpoint+'/delete',{method:'POST'});onSaved();onClose();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><LocalText text="Delete registration" /></button>}
      </>}
      {data.requests.length>0&&<><h3><LocalText text="Change request history" /></h3>{data.requests.map(request=><p key={request.id}>{t(request.status)} · {new Date(request.requestedAt).toLocaleDateString()}</p>)}</>}
    </>}
  </section>;
}

export function RegistrationReviews({endpoint,branches,onClose,onSaved}:{endpoint:string;branches:Branch[];onClose:()=>void;onSaved:()=>void}){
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
  function display(key:string,value:unknown) {
    if (value==null) return '—';
    if (key==='branchId') return branches.find(branch=>branch.id===value)?.name ?? String(value);
    if (key==='trainingPackage' && typeof value==='object') {
      const item=value as {label?:string;id?:string;packageId?:string;total?:number};
      return [item.label ?? item.id ?? item.packageId,item.total===undefined ? null : lkr(item.total)].filter(Boolean).join(' · ');
    }
    if (Array.isArray(value)) return value.join(' + ');
    return typeof value==='boolean' ? t(value?'Yes':'No') : String(value);
  }
  return <section className="card office-section office-form"><div className="section-heading"><h2><LocalText text="Student change approvals" /></h2><button className="dmt-secondary" onClick={onClose}><LocalText text="Back to registrations" /></button></div>
    {error&&<p role="alert" className="staff-error">{t(error)}</p>}
    {items?.length===0&&<p><LocalText text="No pending change requests." /></p>}
    {items?.map(item=><article className="card office-section" key={item.id}><h3>{item.fullName} · {item.requestedBy}</h3>
      <dl className="detail-facts">{Object.entries(item.proposed).map(([key,value])=><div key={key}><dt>{t(labelFor(key))}</dt><dd>{display(key,item.previous[key])} → {display(key,value)}</dd></div>)}</dl>
      <div className="registration-row-actions"><button className="button-primary" disabled={busy} onClick={()=>void review(item.id,true)}><LocalText text="Approve" /></button><button className="dmt-secondary" disabled={busy} onClick={()=>void review(item.id,false)}><LocalText text="Reject" /></button></div>
    </article>)}</section>;
}
