'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, ChevronDown, MessageCircle, MessageSquareText, Plus, Search, Send, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { LocalText, useLocale } from '../localization/locale';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import './feedback.css';

type Kind = 'practical'|'theory'|'mock';
type Category = 'Complaint'|'Suggestion'|'Question'|'Other';
type Status = 'Open'|'In review'|'Resolved';
type Activity = {id:string;title:string;occurredAt:string|null;[key:string]:unknown};
type Ticket = {id:string;category:Category;subject:string;status:Status;createdAt:string;updatedAt:string;contextKind:Kind|null;context:Activity|null;name?:string;branch?:string;registrationId?:string;vehicleClasses?:string;registeredOn?:string;phone?:string;email?:string;packageName?:string};
type Detail = Ticket & {messages:{id:string;author:'student'|'owner';body:string;createdAt:string}[]};
type Page = {items:Ticket[];nextOffset?:number};
const categories:Category[]=['Complaint','Suggestion','Question','Other'];
const statuses:Status[]=['Open','In review','Resolved'];
const activityKinds:Record<Kind,string>={practical:'Practical lesson',theory:'Theory lesson',mock:'Mock exam'};
const date=(value:string|null)=>value?new Date(value).toLocaleString('en-LK',{timeZone:'Asia/Colombo',dateStyle:'medium',timeStyle:'short'}):'—';

function ActivityPicker({kind,value,onChange}:{kind:Kind;value?:Activity;onChange:(activity:Activity|undefined)=>void}) {
  const {t}=useLocale(); const [open,setOpen]=useState(false); const [search,setSearch]=useState('');
  const [items,setItems]=useState<Activity[]>([]);const [loading,setLoading]=useState(false);const [error,setError]=useState('');
  useEffect(()=>{if(!open)return; const controller=new AbortController();const timer=setTimeout(()=>{
    setLoading(true);setError('');void apiRequest<Activity[]>(`/student/feedback/activities?${new URLSearchParams({kind,search})}`,undefined,controller.signal)
      .then(setItems).catch((failure:Error)=>{if(!controller.signal.aborted)setError(failure.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  },180);return()=>{clearTimeout(timer);controller.abort();};},[kind,search,open]);
  return <div className="feedback-picker"><button className="feedback-select" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}><span>{value?.title??t('Select a learning activity')}</span><ChevronDown size={18}/></button>
    {open&&<div className="feedback-options"><label className="feedback-search"><Search size={17}/><input autoFocus placeholder={t('Search activities')} value={search} onChange={event=>setSearch(event.target.value)} aria-label={t('Search activities')} /></label>
      {error&&<p role="alert">{t(error)}</p>}{loading&&<p role="status"><LocalText text="Loading activities…"/></p>}
      <div className="feedback-option-list">{!loading&&items.map(item=><button type="button" key={item.id} onClick={()=>{onChange(item);setOpen(false);}} aria-pressed={value?.id===item.id}><strong>{item.title}</strong><small>{date(item.occurredAt)}</small></button>)}</div>
      {!loading&&!items.length&&<p><LocalText text="No matching learning activities."/></p>}<button type="button" className="feedback-link" onClick={()=>{onChange(undefined);setOpen(false);}}><LocalText text="Clear selection"/></button>
    </div>}
  </div>;
}

function TicketList({items,selected,onOpen}:{items:Ticket[];selected?:string;onOpen:(id:string)=>void}) {
  return <div className="feedback-ticket-list">{items.map(item=><button className="feedback-ticket" key={item.id} aria-pressed={selected===item.id} onClick={()=>onOpen(item.id)}>
    <span className="feedback-ticket-top"><span className="feedback-tag"><LocalText text={item.category}/></span><span className="feedback-status" data-status={item.status}><LocalText text={item.status}/></span></span><strong>{item.subject}</strong>
    {item.name&&<span>{item.name} · {item.branch} · RS-{item.registrationId?.padStart(6,'0')}</span>}<small>{date(item.updatedAt)}</small>
  </button>)}</div>;
}

function ActivityDetails({value,kind}:{value:Activity;kind:Kind}) {
  const details:[string,unknown][]=[['Date',date(value.occurredAt)],['Instructor',value.instructor],['Vehicle',value.vehicle],['Branch',value.branch],['Vehicle class',value.vehicleClass],['Score',value.score],['Topics',Array.isArray(value.topics)?value.topics.join(', '):undefined],['Comments',value.comments],['Reading time (seconds)',value.activeSeconds],['Language',value.medium],['Completed',typeof value.completedAt==='string'?date(value.completedAt):undefined],['Submitted',typeof value.submittedAt==='string'?date(value.submittedAt):undefined]];
  return <div className="feedback-context"><span className="feedback-tag"><LocalText text={activityKinds[kind]}/></span><strong>{value.title}</strong><dl>{details.filter(([,v])=>v!==null&&v!==undefined&&v!=='').map(([label,v])=><div key={label}><dt><LocalText text={label}/></dt><dd>{String(v)}</dd></div>)}</dl></div>;
}

function Conversation({ticket,owner,onClose,onUpdated}:{ticket:Detail;owner:boolean;onClose:()=>void;onUpdated:(ticket:Detail)=>void}) {
  const {t}=useLocale();const [body,setBody]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const requestId=useRef('');
  const endpoint=`/${owner?'staff':'student'}/feedback/${ticket.id}`;
  async function action(work:()=>Promise<Detail>){setBusy(true);setError('');try{onUpdated(await work());}catch(failure){setError(failure instanceof Error?failure.message:'Try again.');}finally{setBusy(false);}}
  return <section className="feedback-card feedback-conversation"><button className="feedback-link" type="button" onClick={onClose}><ArrowLeft size={16}/><LocalText text="Back to feedback"/></button>
    <div className="feedback-ticket-top"><h2>{ticket.subject}</h2><span className="feedback-status" data-status={ticket.status}><LocalText text={ticket.status}/></span></div><small>{date(ticket.createdAt)} · <LocalText text={ticket.category}/></small>
    {owner&&<div className="feedback-context"><strong>{ticket.name}</strong><dl>{[['Registration number',`RS-${ticket.registrationId?.padStart(6,'0')}`],['Branch',ticket.branch],['Personal telephone number',ticket.phone],['Email address',ticket.email],['Vehicle class',ticket.vehicleClasses],['Training package',ticket.packageName],['Registration date',ticket.registeredOn]].map(([label,value])=><div key={label}><dt><LocalText text={label??''}/></dt><dd>{value||'—'}</dd></div>)}</dl></div>}
    {ticket.context&&ticket.contextKind&&<ActivityDetails kind={ticket.contextKind} value={ticket.context}/>}
    {owner&&<label className="feedback-field"><span><LocalText text="Review status"/></span><select disabled={busy} value={ticket.status} onChange={event=>void action(()=>apiRequest<Detail>(`${endpoint}/status`,{body:{status:event.target.value}}))}>{statuses.map(status=><option key={status} value={status}>{t(status)}</option>)}</select></label>}
    <div className="feedback-thread">{ticket.messages.map(message=><article key={message.id} className="feedback-message" data-owner={message.author==='owner'}><strong><LocalText text={message.author==='owner'?'Owner':owner?'Student':'You'}/></strong><p>{message.body}</p><small>{date(message.createdAt)}</small></article>)}</div>
    {error&&<p className="staff-error" role="alert">{t(error)}</p>}
    <form className="feedback-form" onSubmit={event=>{event.preventDefault();if(!body.trim())return;requestId.current||=crypto.randomUUID();void action(async()=>{const result=await apiRequest<Detail>(`${endpoint}/reply`,{body:{id:requestId.current,body}});requestId.current='';setBody('');return result;});}}>
      <label className="feedback-field"><span><LocalText text="Write a reply"/></span><textarea rows={4} maxLength={5000} value={body} onChange={event=>setBody(event.target.value)} required/></label><button className="feedback-primary" disabled={busy||!body.trim()}><Send size={17}/><LocalText text="Send reply"/></button>
    </form>
  </section>;
}

export function StudentFeedback() {
  const {t}=useLocale();const [page,setPage]=useState<Page>();const [ticket,setTicket]=useState<Detail>();const [compose,setCompose]=useState(false);const [category,setCategory]=useState<Category>('Complaint');const [kind,setKind]=useState<Kind|''>('');const [activity,setActivity]=useState<Activity>();const [busy,setBusy]=useState(false);const [error,setError]=useState('');const requestId=useRef('');
  const refresh=()=>apiRequest<Page>('/student/feedback').then(setPage);
  useEffect(()=>{void apiRequest<Page>('/student/feedback').then(setPage).catch((failure:Error)=>setError(failure.message));},[]);
  async function open(id:string){setCompose(false);setError('');try{setTicket(await apiRequest<Detail>(`/student/feedback/${id}`));}catch(failure){setError((failure as Error).message);}}
  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const fields=new FormData(event.currentTarget);if(kind&&!activity){setError('Select a learning activity or choose no linked activity.');return;}requestId.current||=crypto.randomUUID();setBusy(true);setError('');void apiRequest<Detail>('/student/feedback',{body:{id:requestId.current,category,subject:fields.get('subject'),body:fields.get('body'),...(kind&&activity?{context:{kind,id:activity.id}}:{})}}).then(async result=>{setCompose(false);setTicket(result);requestId.current='';setKind('');setActivity(undefined);await refresh();}).catch((failure:Error)=>setError(failure.message)).finally(()=>setBusy(false));}
  return <div className="feedback-workspace"><div className="feedback-hero"><div><h1><LocalText text="Feedback & support"/></h1><p><LocalText text="Share a concern, suggestion or question directly with the school owner."/></p><span><ShieldCheck size={16}/><LocalText text="Private conversation with the owner"/></span></div><MessageCircle size={48}/></div>
    {error&&<p role="alert" className="staff-error">{t(error)}</p>}
    {ticket?<Conversation key={ticket.id} ticket={ticket} owner={false} onClose={()=>{setTicket(undefined);void refresh();}} onUpdated={setTicket}/>:compose?<section className="feedback-card"><button className="feedback-link" onClick={()=>{setCompose(false);setError('');}}><ArrowLeft size={17}/><LocalText text="Back to feedback"/></button><h2><LocalText text="New feedback"/></h2><form className="feedback-form" onSubmit={submit}>
      <div className="feedback-categories" role="group" aria-label={t('Feedback type')}>{categories.map(item=><button type="button" key={item} aria-pressed={category===item} onClick={()=>setCategory(item)}><LocalText text={item}/></button>)}</div>
      <label className="feedback-field"><span><LocalText text="Subject"/></span><input name="subject" required maxLength={160}/></label>
      <label className="feedback-field"><span><LocalText text="Related learning activity (optional)"/></span><select value={kind} onChange={event=>{setKind(event.target.value as Kind|'');setActivity(undefined);}}><option value="">{t('No linked activity')}</option>{Object.entries(activityKinds).map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></label>
      {kind&&<ActivityPicker key={kind} kind={kind} value={activity} onChange={setActivity}/>}
      <label className="feedback-field"><span><LocalText text="Tell us what happened"/></span><textarea name="body" rows={6} maxLength={5000} required/></label><button className="feedback-primary" disabled={busy}><Send size={17}/><LocalText text="Send feedback"/></button>
    </form></section>:<section className="feedback-card"><div className="feedback-ticket-top"><h2><LocalText text="My feedback"/></h2><button className="feedback-primary" onClick={()=>{setCompose(true);setError('');}}><Plus size={17}/><LocalText text="New feedback"/></button></div>{page?.items.length?<TicketList items={page.items} onOpen={open}/>:page?<p><LocalText text="No feedback submitted yet."/></p>:<p role="status"><LocalText text="Loading feedback…"/></p>}{page?.nextOffset!==undefined&&<button className="feedback-link" onClick={()=>void apiRequest<Page>(`/student/feedback?offset=${page.nextOffset}`).then(next=>setPage({items:[...page.items,...next.items],nextOffset:next.nextOffset})).catch((failure:Error)=>setError(failure.message))}><LocalText text="Load more"/></button>}</section>}
  </div>;
}

export function OwnerFeedback() {
  const {t}=useLocale();const [account,setAccount]=useState<WorkspaceAccount>();const [branches,setBranches]=useState<{id:string;name:string}[]>([]);const [filters,setFilters]=useState({search:'',branch:'',status:'',category:''});const [page,setPage]=useState<Page>();const [ticket,setTicket]=useState<Detail>();const [error,setError]=useState('');
  useEffect(()=>{void apiRequest<WorkspaceAccount>('/staff/me').then(async actor=>{setAccount(actor);if(actor.role==='owner')setBranches(await apiRequest('/staff/branches'));}).catch((failure:Error)=>setError(failure.message));},[]);
  const query=new URLSearchParams(Object.entries(filters).filter(([,v])=>v)).toString();
  const endpoint=`/staff/feedback?${query}`;
  useEffect(()=>{if(account?.role!=='owner')return;const controller=new AbortController();const timer=setTimeout(()=>{void apiRequest<Page>(endpoint,undefined,controller.signal).then(setPage).catch((failure:Error)=>{if(!controller.signal.aborted)setError(failure.message);});},200);return()=>{clearTimeout(timer);controller.abort();};},[account?.role,endpoint]);
  function open(id:string){setError('');void apiRequest<Detail>(`/staff/feedback/${id}`).then(setTicket).catch((failure:Error)=>setError(failure.message));}
  function update(detail:Detail){setTicket(detail);void apiRequest<Page>(endpoint).then(setPage).catch((failure:Error)=>setError(failure.message));}
  return <OperationsShell account={account} loading={!account && !error} title={t('Student feedback')} description="Review private complaints, suggestions and questions from learners across all branches."><div className="feedback-workspace">{error&&<p className="staff-error" role="alert">{t(error)}</p>}{account?.role==='owner'?<div className="feedback-owner-grid"><section className="feedback-card"><div className="feedback-ticket-top"><h2><LocalText text="Feedback inbox"/></h2><MessageSquareText size={23}/></div><label className="feedback-search"><Search size={17}/><input aria-label={t('Search feedback')} placeholder={t('Search feedback')} value={filters.search} onChange={event=>setFilters({...filters,search:event.target.value})}/></label><div className="feedback-filter"><label className="feedback-field"><span><LocalText text="Branch"/></span><select value={filters.branch} onChange={event=>setFilters({...filters,branch:event.target.value})}><option value="">{t('All branches')}</option>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label><label className="feedback-field"><span><LocalText text="Status"/></span><select value={filters.status} onChange={event=>setFilters({...filters,status:event.target.value})}><option value="">{t('All statuses')}</option>{statuses.map(status=><option key={status} value={status}>{t(status)}</option>)}</select></label><label className="feedback-field"><span><LocalText text="Feedback type"/></span><select value={filters.category} onChange={event=>setFilters({...filters,category:event.target.value})}><option value="">{t('All types')}</option>{categories.map(category=><option key={category} value={category}>{t(category)}</option>)}</select></label></div>{page?.items.length?<TicketList items={page.items} selected={ticket?.id} onOpen={open}/>:page?<p><LocalText text="No feedback matches this view."/></p>:<p role="status"><LocalText text="Loading feedback…"/></p>}{page?.nextOffset!==undefined&&<button className="feedback-link" onClick={()=>void apiRequest<Page>(`${endpoint}&offset=${page.nextOffset}`).then(next=>setPage({items:[...page.items,...next.items],nextOffset:next.nextOffset})).catch((failure:Error)=>setError(failure.message))}><LocalText text="Load more"/></button>}</section>{ticket?<Conversation key={ticket.id} ticket={ticket} owner onUpdated={update} onClose={()=>setTicket(undefined)}/>:<section className="feedback-card feedback-empty"><CheckCircle2 size={30}/><h2><LocalText text="Select feedback to review"/></h2><p><LocalText text="Open a conversation to see the learner details and respond."/></p></section>}</div>:account?<p role="alert"><LocalText text="Only the owner can review student feedback."/></p>:<p role="status"><LocalText text="Loading feedback…"/></p>}</div></OperationsShell>;
}
