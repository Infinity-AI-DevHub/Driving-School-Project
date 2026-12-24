'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Bell, Check, CircleAlert, Wallet, RefreshCw, ChevronDown, Clock3, FileText, MessageSquareText, Search, Send, UsersRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { slotTime } from '../training/training-data';
import './sms.css';

type Status = { enabled:boolean; automatic:boolean; examReminders:boolean; fleetAlerts:boolean };
const issueText = {
  authentication:'Text.lk denied access. Check the API token.',
  recharge:'Text.lk reported insufficient or expired credit. Top up your account to keep sending SMS.',
  sender:'Text.lk rejected the sender ID. Check that it is approved and entered correctly.',
  'rate-limit':'Text.lk is limiting requests. Wait briefly and try again.',
  provider:'Text.lk is currently unavailable. Check the provider dashboard.',
  connection:'Could not connect to Text.lk. Check connectivity and try again.',
  response:'Text.lk returned an unexpected response. Check the provider dashboard.',
  rejected:'Text.lk rejected the request. Check the provider dashboard.',
} as const;
type Issue = keyof typeof issueText;
type Diagnostics = {
  balance: { state:'ready'; units:number|null; expires:string|null; expired?:true; expiryConflict?:true } | { state:Issue };
  lastFailure?: { issue:Issue; at:string; uncertain:boolean };
};
type Medium = 'en'|'si'|'ta';
type Student = { id:string; name:string; branch:string; number:string|null; medium:Medium };
type Recipient = { number:string; studentId:string|null; name:string|null };
type Preview = { recipients:Recipient[]; message:string };
type Log = { id:string; category:string; status:string; number:string|null; student:string|null; updatedAt:string; providerReference:string|null };
type Page = { items:Log[]; nextBefore?:string };
const path='/staff/sms';
const mediumLabels = { en:'English', si:'Sinhala + English', ta:'Tamil + English' } as const;
const templates = [
  { label:'Branch closure', text:{en:'Ruwansiri Driving School: Our [branch] office will be closed on [date]. Please contact the branch to arrange a new time.',si:'රුවන්සිරි රියදුරු පාසල: අපගේ [branch] ශාඛාව [date] දින වසා තැබේ. නව වේලාවක් සඳහා ශාඛාව අමතන්න.',ta:'ருவன்சிறி சாரதி பயிற்சிப் பள்ளி: எமது [branch] கிளை [date] அன்று மூடப்படும். புதிய நேரத்திற்கு கிளையைத் தொடர்புகொள்ளுங்கள்.'} },
  { label:'Document follow-up', text:{en:'Ruwansiri Driving School: Please contact your branch about outstanding documents for your registration.',si:'රුවන්සිරි රියදුරු පාසල: ඔබගේ ලියාපදිංචියට අවශ්‍ය ඉතිරි ලේඛන පිළිබඳ ශාඛාව අමතන්න.',ta:'ருவன்சிறி சாரதி பயிற்சிப் பள்ளி: உங்கள் பதிவுக்குத் தேவையான மீதமுள்ள ஆவணங்கள் தொடர்பாக கிளையைத் தொடர்புகொள்ளுங்கள்.'} },
  { label:'General announcement', text:{en:'Ruwansiri Driving School: ',si:'රුවන්සිරි රියදුරු පාසල: ',ta:'ருவன்சிறி சாரதி பயிற்சிப் பள்ளி: '} },
];
const statusLabels:Record<string,string> = { pending:'Queued', sending:'Sending', accepted:'Provider accepted', rejected:'Provider rejected', unknown:'Outcome uncertain', skipped:'Skipped' };

export function SmsWorkspace() {
  const { t: translateInterface } = useLocale();
  const [actor,setActor]=useState<WorkspaceAccount>();
  const [status,setStatus]=useState<Status>();
  const [error,setError]=useState('');
  useEffect(() => {
    const controller=new AbortController();
    void (async () => {
      try {
        const user=await apiRequest<WorkspaceAccount>('/staff/me',undefined,controller.signal);
        setActor(user);
        if (user.role==='owner') setStatus(await apiRequest<Status>(path,undefined,controller.signal));
      } catch(failure) { if (!controller.signal.aborted) setError(failure instanceof Error?failure.message:'Could not open SMS.'); }
    })();
    return () => controller.abort();
  },[]);
  return <OperationsShell account={actor} loading={!actor && !error} title={translateInterface("SMS centre")} description="Review automated notices and send messages to students or other mobile numbers.">
    {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
    {actor && actor.role!=='owner' ? <p role="alert"><LocalText text={"Only the owner can use the SMS centre."} /></p> :
      status ? <SmsDesk status={status} /> : !error && <p role="status"><LocalText text={"Opening SMS centre…"} /></p>}
  </OperationsShell>;
}

function GatewayDiagnostics({ enabled }: { enabled:boolean }) {
  const { t } = useLocale();
  const [data,setData] = useState<Diagnostics>();
  const [error,setError] = useState(false);
  const [revision,refresh] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const load = async (force=false) => {
      try {
        const { diagnostics } = await apiRequest<{ diagnostics:Diagnostics }>(`${path}/diagnostics${force ? '?refresh=1' : ''}`,undefined,controller.signal);
        if (!controller.signal.aborted) { setData(diagnostics); setError(false); }
      } catch { if (!controller.signal.aborted) setError(true); }
    };
    void load(revision>0);
    const timer = window.setInterval(() => { if (!document.hidden) void load(); },30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [enabled,revision]);
  if (!enabled) return null;
  const balance = error ? undefined : data?.balance;
  const ready = balance?.state === 'ready';
  const units = ready ? balance.units : null;
  const expired = ready && balance.expired;
  const low = units !== null && units <= 100;
  const failure = data?.lastFailure;
  return <section className="card office-section sms-panel sms-gateway-panel">
    <div className="section-heading">
      <h2><span className="sms-icon"><Wallet size={20} aria-hidden="true" /></span><LocalText text="SMS balance and gateway" /></h2>
      <button type="button" className="dmt-secondary" onClick={() => refresh(revision+1)}><RefreshCw size={16} aria-hidden="true" /> <LocalText text="Refresh status" /></button>
    </div>
    {ready && <div className="sms-balance-reading">
      <span><LocalText text="SMS units remaining" /></span>
      <strong>{units === null ? t('Unlimited') : units.toLocaleString()}</strong>
      {balance.expires && <small><LocalText text="Balance expiry" /> · {balance.expires}</small>}
    </div>}
    {(expired || low) && <p className="sms-gateway-warning" role="status"><CircleAlert size={20} aria-hidden="true" />
      {expired ? t('Your Text.lk SMS balance has expired. Top up the account before sending.') :
        t('Only {count} SMS units left. Top up your Text.lk account to keep sending messages.').replace('{count}',String(units))}
      {' '}<a href="https://app.text.lk/" target="_blank" rel="noreferrer"><LocalText text="Open Text.lk" /></a>
    </p>}
    {ready && balance.expiryConflict && <p className="sms-gateway-warning" role="status"><CircleAlert size={20}/><LocalText text="Text.lk reports available credit but also a past expiry date. The provider balance data is inconsistent."/> <a href="https://app.text.lk/" target="_blank" rel="noreferrer"><LocalText text="Open Text.lk"/></a></p>}
    {error ? <p className="staff-error" role="alert"><LocalText text="Gateway status could not be loaded. Try again." /></p> :
      balance && balance.state !== 'ready' ? <p className="staff-error" role="alert">{t(issueText[balance.state])}</p> :
      !data && <p role="status"><LocalText text="Checking SMS balance…" /></p>}
    {failure && <p className="staff-error" role="alert"><strong><LocalText text="Latest sending issue" /></strong> · {slotTime(failure.at)}
      <br />{t(issueText[failure.issue])}{failure.uncertain && <> <LocalText text="Check message history before retrying to avoid a duplicate." /></>}
    </p>}
  </section>;
}

function SmsDesk({status}: {status:Status}) {
  const { t: translateInterface } = useLocale();
  const [tab,setTab]=useState<'compose'|'history'>('compose');
  return <div className="sms-workspace">
    <section className="sms-banner" data-enabled={status.enabled} aria-label={translateInterface("SMS delivery settings")}>
      <span className="sms-icon"><Bell size={20} aria-hidden="true" /></span><div><strong>{translateInterface(status.enabled?'Text.lk sending enabled':'Text.lk sending disabled')}</strong>
        <p>{translateInterface(status.enabled?'Status shows provider acceptance after queuing.':'You can prepare and preview a message. Sending requires the API token and approved sender ID.')}</p></div>
    </section>
    <GatewayDiagnostics enabled={status.enabled} />
    <div className="sms-tabs" role="group" aria-label={translateInterface("SMS centre sections")}>
      <button type="button" aria-pressed={tab==='compose'} onClick={() => setTab('compose')}><MessageSquareText size={17} aria-hidden="true" /><LocalText text={"Compose"} /></button>
      <button type="button" aria-pressed={tab==='history'} onClick={() => setTab('history')}><Clock3 size={17} aria-hidden="true" /><LocalText text={"Send history"} /></button>
    </div>
    <div hidden={tab !== 'compose'}><Composer enabled={status.enabled} /></div>
    {tab === 'history' && <History />}
    <details className="card office-section sms-automation">
      <summary><span className="sms-icon"><Bell size={18} aria-hidden="true" /></span><LocalText text={"Automated notices"} /><ChevronDown className="sms-chevron" size={19} aria-hidden="true" /></summary>
      <ul>
        <li><strong data-enabled={status.automatic}>{translateInterface(status.automatic ? 'Enabled' : 'Disabled')}</strong> <LocalText text={"· Registration welcomes, payment receipts and deadlines, bookings and changes, lesson reminders and completion, DMT dates, results and marks, paperwork and licence updates."} /></li>
        <li><strong data-enabled={status.examReminders}>{translateInterface(status.examReminders ? 'Enabled' : 'Disabled')}</strong> <LocalText text={"· Official DMT exam and retest reminders."} /></li>
        <li><strong data-enabled={status.fleetAlerts}>{translateInterface(status.fleetAlerts ? 'Enabled' : 'Disabled')}</strong> <LocalText text={"· Recent vehicle movement without an approved handover or active lesson."} /></li>
      </ul>
    </details>
  </div>;
}

function Composer({enabled}: {enabled:boolean}) {
  const { t: translateInterface } = useLocale();
  const [students,setStudents]=useState<Student[]>([]);
  const [medium,setMedium]=useState<Medium>('en');
  const [chosen,setChosen]=useState<Student[]>([]);
  const [search,setSearch]=useState('');
  const [numbers,setNumbers]=useState('');
  const [message,setMessage]=useState('');
  const [englishMessage,setEnglishMessage]=useState('');
  const [review,setReview]=useState<(Preview & { id:string; studentIds:string[]; numbers:string[]; localMessage:string; englishMessage?:string })>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  useEffect(() => {
    const controller=new AbortController();
    void apiRequest<Student[]>(`${path}/students?medium=${medium}`,undefined,controller.signal).then(setStudents).catch((error:Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  },[medium]);

  async function run(work:()=>Promise<void>) {
    setBusy(true);setError('');setNotice('');
    try{ await work(); }
    catch(failure){ setError(failure instanceof Error?failure.message:'Could not complete the SMS request.'); }
    finally{ setBusy(false); }
  }
  const invalidate=()=>setReview(undefined);
  const bilingual=medium!=='en';
  return <div className="sms-compose">
    <section className="card office-section sms-panel">
      <h2><span className="sms-icon"><UsersRound size={21} aria-hidden="true" /></span><LocalText text={"Recipients"} /></h2>
      <label className="sms-field"><span><LocalText text="SMS language" /></span><select value={medium} disabled={busy} onChange={(event) => {
        setMedium(event.target.value as Medium); setSearch(''); setChosen([]); setStudents([]); setMessage(''); setEnglishMessage(''); invalidate();
      }}>{(Object.keys(mediumLabels) as Medium[]).map(language => <option key={language} value={language}>{translateInterface(mediumLabels[language])}</option>)}</select></label>
      <form className="sms-search" onSubmit={(event) => {
        event.preventDefault();
        void run(async () => setStudents(await apiRequest<Student[]>(`${path}/students?${new URLSearchParams({search,medium})}`)));
      }}>
        <label className="sms-field"><span><LocalText text={"Find registered students"} /></span><input type="search" value={search} maxLength={160}
          onChange={(event) => setSearch(event.target.value)} placeholder={translateInterface("Name or RS-000123")} /></label>
        <button className="sms-secondary" disabled={busy}><Search size={17} aria-hidden="true" /><LocalText text={"Search"} /></button>
      </form>
      <ul className="sms-students">
        {students.map((student) => {
          const checked=chosen.some(({id}) => id===student.id);
          return <li key={student.id}><label data-selected={checked}><input type="checkbox" checked={checked} disabled={busy || !student.number || (!checked && chosen.length>=50)}
            onChange={(event) => { setChosen(event.target.checked?[...chosen,student]:chosen.filter(({id})=>id!==student.id)); invalidate(); }} />
            <span><strong>{student.name}</strong><small>{student.branch} · {student.number ?? translateInterface('No valid mobile')}</small></span></label></li>;
        })}
      </ul>
      {!students.length && <p><LocalText text={"No students found."} /></p>}
      <details className="sms-selected" hidden={!chosen.length}><summary><span>{chosen.length} <LocalText text={"selected students"} /></span><ChevronDown className="sms-chevron" size={16} aria-hidden="true" /></summary><div className="sms-actions">
        {chosen.map((student) => <button key={student.id} className="sms-secondary" type="button" disabled={busy} onClick={() => {
          setChosen(chosen.filter(({ id })=>id!==student.id)); invalidate();
        }} aria-label={translateInterface("Remove") + " " + student.name}>{student.name}<X size={15} aria-hidden="true" /></button>)}
      </div></details>
      <label className="sms-field"><span><LocalText text={"Other Sri Lankan mobile numbers"} /></span>
        <textarea rows={3} maxLength={1550} value={numbers} disabled={busy} placeholder={translateInterface("One number per line, or separate with commas")}
          onChange={(event) => { setNumbers(event.target.value); invalidate(); }} /></label>
    </section>
    <section className="card office-section sms-panel">
      <h2><span className="sms-icon"><MessageSquareText size={21} aria-hidden="true" /></span><LocalText text={"Message"} /></h2>
      <div className="sms-actions">{templates.map((item) => <button key={item.label} type="button" className="sms-secondary" disabled={busy}
        onClick={() => { setMessage(item.text[medium]); setEnglishMessage(bilingual?item.text.en:''); invalidate(); }}><FileText size={15} aria-hidden="true" /><LocalText text={item.label} /></button>)}</div>
      <label className="sms-field"><span><LocalText text={bilingual?medium==='si'?'Sinhala SMS text':'Tamil SMS text':'SMS text'} /></span><textarea rows={6} maxLength={480} value={message} disabled={busy}
        onChange={(event) => { setMessage(event.target.value); invalidate(); }} /></label>
      <small className="sms-count">{message.length}<LocalText text={"/480 characters. Long or Unicode messages can use multiple SMS segments."} /></small>
      {bilingual && <>
        <label className="sms-field"><span><LocalText text="English SMS text" /></span><textarea rows={6} maxLength={480} value={englishMessage} disabled={busy} onChange={event=>{setEnglishMessage(event.target.value);invalidate();}} /></label>
        <small className="sms-count">{englishMessage.length}<LocalText text="/480 characters. Long or Unicode messages can use multiple SMS segments." /></small>
        <p><LocalText text="Both language versions will be sent in one message." /></p>
      </>}
      <button type="button" className="button-primary" disabled={busy || !message.trim() || (bilingual&&!englishMessage.trim()) || (!chosen.length && !numbers.trim())}
        onClick={() => void run(async () => {
          const input={ studentIds:chosen.map(({id})=>id),numbers:numbers.split(/[\n,;]+/).map((value)=>value.trim()).filter(Boolean),message,medium,...(bilingual&&{englishMessage}) };
          const result=await apiRequest<Preview>(`${path}/preview`,{body:input});
          setReview({ ...result,id:crypto.randomUUID(),studentIds:input.studentIds,numbers:input.numbers,localMessage:message,...(bilingual&&{englishMessage}) });
        })}><LocalText text={"Review message"} /><ChevronDown size={16} aria-hidden="true" /></button>
      {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
      {notice && <p className="office-notice" role="status">{translateInterface(notice)}</p>}
      {review && <section className="sms-preview" aria-label={translateInterface("SMS preview")}>
        <h3><LocalText text={"SMS preview"} /></h3>
        <strong>{review.recipients.length} <LocalText text={"unique recipients"} /></strong>
        <p>{review.message}</p>
        <ul>{review.recipients.map(({number,name}) => <li key={number}>{name ? `${name} · ` : ''}+{number}</li>)}</ul>
        <button type="button" className="button-primary" disabled={busy || !enabled || /\[(branch|date)\]/i.test(review.message)} onClick={() => void run(async () => {
          await apiRequest(`${path}/send`,{body:{id:review.id,studentIds:review.studentIds,numbers:review.numbers,message:review.localMessage,...(review.englishMessage&&{englishMessage:review.englishMessage}),
            reviewedNumbers:review.recipients.map(({number})=>number),medium,confirmed:true}});
          setReview(undefined); setChosen([]); setNumbers(''); setMessage(''); setEnglishMessage('');
          setNotice(`Queued for ${review.recipients.length} recipients. Check Send history for outcomes.`);
        })}><Send size={17} aria-hidden="true" /><LocalText text={"Confirm send"} /></button>
        {/\[(branch|date)\]/i.test(review.message) && <p><LocalText text={"Fill in the bracketed details before sending."} /></p>}
      </section>}
    </section>
  </div>;
}

function History() {
  const { t: translateInterface } = useLocale();
  const [page,setPage]=useState<Page>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(() => {
    const controller=new AbortController();
    void apiRequest<Page>(`${path}/history`,undefined,controller.signal).then(setPage).catch((failure:Error) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  },[]);
  async function load(append=false) {
    setBusy(true);setError('');
    try {
      const result=await apiRequest<Page>(`${path}/history${append&&page?.nextBefore?`?before=${page.nextBefore}`:''}`);
      setPage({ ...result,items:append?[...(page?.items??[]),...result.items]:result.items });
    } catch(failure) { setError(failure instanceof Error?failure.message:'Could not load SMS history.'); }
    finally { setBusy(false); }
  }
  return <section className="card office-section sms-panel">
    <div className="section-heading"><h2><LocalText text={"Message outcomes"} /></h2><button type="button" className="sms-secondary" disabled={busy} onClick={() => void load()}><LocalText text={"Refresh"} /></button></div>
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    {page?.items.length===0 && <p><LocalText text={"No messages recorded yet."} /></p>}
    {!page && !error && <p role="status"><LocalText text={"Loading messages…"} /></p>}
    <ul className="sms-history">{page?.items.map((item) => <li key={item.id}>
      <div><strong>{item.student ?? item.number ?? 'Automatic notice'}</strong><p>{item.category.replaceAll('_',' ')} · {slotTime(item.updatedAt)}</p>
        {item.providerReference && <small><LocalText text={"Text.lk reference"} /> {item.providerReference}</small>}</div>
      <span className="operations-status" data-tone={item.status==='accepted'?'success':'pending'}>{item.status==='accepted'&&<Check size={13} aria-hidden="true" />} {translateInterface(statusLabels[item.status] ?? item.status)}</span>
    </li>)}</ul>
    {page?.nextBefore && <button type="button" className="sms-secondary" disabled={busy} onClick={() => void load(true)}><LocalText text={"Load older messages"} /></button>}
  </section>;
}
