'use client';

import { LocalText, useLocale } from '../localization/locale';

import { FilePlus2, Search, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ApiError, apiDownloadUrl, apiRequest } from '../../lib/api';
import { BranchPicker, OperationsShell, type WorkspaceAccount } from './operations-shell';
import { LearningProgress, type ProgressReport } from './learning-progress';
import { DmtUpdateHistory,type DmtSubmissionOptions } from './dmt-updates';
import { DmtCasePanel, type DmtCase } from './dmt-case';
import { DmtEditor, type DmtRecord, type ExamNotice } from './dmt-record';
import { StudentCard, type StudentCardData } from './student-card';
import { lkr, type Catalog } from '../pricing/catalog';
import { EnquiryDesk, LearnerDeskRecord, type Enquiry } from './front-desk-records';
import { useListReturn } from '../navigation/list-return';
import { RegistrationDetails, RegistrationReviews, type RegistrationDetailData } from './registration-details';
import { TraineeApplication } from './trainee-application';

type Branch = { id: string; name: string };
type Session = WorkspaceAccount & { branches: Branch[] };
type Registration = { progressStage?:number; id: string; branchId:string; reference: string; fullName: string; branchName: string; vehicleClasses: string; registeredOn: string; cardIssuedAt: string | null; pricing: { label: string; total: number } | null; dmt?: DmtSummary };
type DmtSummary = { paperwork: string; followUpOn: string | null; licenceIssuedOn: string | null; missingDocuments: number; updatedAt?: string | null };
type Page = { items: Registration[]; nextBefore?: string };

const progressLabels = ['Registered', 'Written test passed', 'Practical test passed', 'Licence issued'];

function LearnerProgress({stage}:{stage:number}) {
  const {t}=useLocale();
  const label=t(progressLabels[stage-1]);
  return <div className="registration-progress">
    <div><strong><LocalText text="Student progress" /></strong><strong>{stage*25}%</strong></div>
    <progress value={stage} max={4} aria-label={t('Student progress')} aria-valuetext={label} data-stage={stage}/>
    <small>{label}</small>
  </div>;
}

function directory(branchId: string) {
  return `/branches/${branchId}/registrations`;
}

export function RegistrationWorkspace() {
  const { t: translateInterface } = useLocale();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [branchId, setBranchId] = useState('');
  const [error, setError] = useState('');
  const [signIn, setSignIn] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadAccess() {
      try {
        const account = await apiRequest<WorkspaceAccount>('/staff/me', undefined, controller.signal);
        if (account.role === 'instructor') {
          setSession({ ...account, branches: [] });
          setError('Learner registration is available to front-desk, main office and owner accounts.');
          return;
        }
        const branches = await apiRequest<Branch[]>('/staff/student-branches', undefined, controller.signal);
        setSession({ ...account, branches });
        const requested = new URLSearchParams(window.location.search).get('branch');
        setBranchId(branches.find(({ id }) => id === requested)?.id ?? (account.role==='front_desk' ? branches[0]?.id ?? '' : 'all'));
      } catch (error) {
        if (controller.signal.aborted) return;
        setSignIn(error instanceof ApiError && error.status === 401);
        setError(error instanceof Error ? error.message : 'Could not open registrations.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadAccess();
    return () => controller.abort();
  }, []);

  return (
    <OperationsShell account={session ?? undefined} loading={loading} title="Learner registrations"
      description="Manage branch applications, student cards and DMT records."
      tools={session?.branches.length ? <BranchPicker fixed={session.role === 'front_desk'} branches={session.role==='front_desk'?session.branches:[{id:'all',name:translateInterface('All branches')},...session.branches]} value={branchId} onChange={setBranchId} /> : undefined}>
      {loading && <p role="status"><LocalText text={"Checking staff access…"} /></p>}
      {error && <div className="staff-error" role="alert">{translateInterface(error)}{signIn && <> <Link href="/login" className="text-link"><LocalText text={"Sign in"} /></Link></>}</div>}
      {session && session.role !== 'instructor' && (session.branches.length ? (
        <BranchRegistrations key={branchId} branchId={branchId} branches={session.branches} owner={session.role === 'owner'} canWrite canManageDmt={session.role !== 'front_desk'} />
      ) : <p><LocalText text={"No branches are available to this account."} /></p>)}
    </OperationsShell>
  );
}

function BranchRegistrations({ branchId, branches, canWrite, canManageDmt, owner }: { branches:Branch[]; owner:boolean; branchId: string; canWrite: boolean; canManageDmt: boolean }) {
  const { t: translateInterface } = useLocale();
  const queues = [['missing','Missing documents'],['arrange','Exams to arrange'],['results','Results to enter'],
    ['follow-up','Follow-up scheduled'],['all','All registrations']] as const;
  const [queue, setQueue] = useState<string>(() => {
    const requested = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('queue');
    return canManageDmt && queues.some(([key]) => key === requested) ? requested! : canWrite ? 'all' : 'missing';
  });
  const [results, setResults] = useState<Page | null>(null);
  const blankFilters = {search:'',vehicleClass:'',medium:'',card:'',from:'',to:''};
  const [filters,setFilters] = useState(blankFilters);
  const [applied,setApplied] = useState(blankFilters);
  const [classes,setClasses] = useState<Catalog['vehicleClasses']>([]);
  const [showFilters,setShowFilters] = useState(false);
  useEffect(() => { void apiRequest<Catalog>('/pricing').then(({vehicleClasses})=>setClasses(vehicleClasses)).catch(()=>{}); },[]);
  const [creating, setCreating] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('new'));
  const [draft, setDraft] = useState<{ requestId: string; enquiryId?: string; values: Record<string, string> }>();
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [enquiry, setEnquiry] = useState<Enquiry>();
  const [details, setDetails] = useState<Registration>();
  const [reviews, setReviews] = useState(false);
  const [deskRecord, setDeskRecord] = useState<Registration>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [report, setReport] = useState<{ name: string; data: ProgressReport } | null>(null);
  const [dmt, setDmt] = useState<{ item: Registration; record: DmtRecord; caseRecord: DmtCase } | null>(null);
  const [card, setCard] = useState<StudentCardData | null>(null);
  function closePanel() {
    if (details) setDetails(undefined);
    else if (deskRecord) setDeskRecord(undefined);
    else if (report) setReport(null);
    else if (dmt) {setDmt(null);setError('');}
  }
  const markListReturn=useListReturn(Boolean(details || deskRecord || report || dmt),closePanel);
  function markLearner(id:string,button:HTMLElement) {
    markListReturn(`registration-row-${id}`,button);
  }
  const requestId = useRef('');
  const cardElement = useRef<HTMLElement>(null);


  const [formBranch,setFormBranch]=useState(branchId==='all' ? branches[0]?.id ?? '' : branchId);
  const cardId=card?.id,cardBranch=card?.branchId;
  useEffect(()=>{if(cardId)cardElement.current?.focus();},[cardId]);
  useEffect(()=>{
    if(!cardId || !cardBranch)return;
    const controller=new AbortController();
    const refresh=()=>{if(!document.hidden) void apiRequest<StudentCardData>(`${directory(cardBranch)}/${cardId}/card`,undefined,controller.signal).then(value=>{if(!controller.signal.aborted)setCard(value);}).catch(()=>{});};
    const timer=window.setInterval(refresh,15000);
    window.addEventListener('focus',refresh);
    return ()=>{controller.abort();window.clearInterval(timer);window.removeEventListener('focus',refresh);};
  },[cardId,cardBranch]);
  const endpoint = directory(formBranch);
  const listDirectory=directory(branchId);
  const itemEndpoint=(item:Registration)=>`${directory(item.branchId)}/${item.id}`;
  const params = new URLSearchParams(Object.entries(applied).filter(([,value])=>value));
  if (queue !== 'all') params.set('dmtQueue',queue);
  const query = params.toString();
  const listEndpoint = query ? `${listDirectory}?${query}` : listDirectory;
  function updateDetailRow(updated?:RegistrationDetailData) {
    if (!details) return;
    const id=details.id;
    const name=branches.find(branch=>branch.id===updated?.branchId)?.name;
    setResults(current=>current && {...current,items:current.items.flatMap(item=>{
      if (item.id!==id) return [item];
      if (!updated || (branchId!=='all' && updated.branchId!==branchId)) return [];
      return [{...item,fullName:updated.fullName,registeredOn:updated.registeredOn,branchId:updated.branchId,branchName:name??item.branchName,
        vehicleClasses:updated.vehicleClasses,pricing:updated.application.pricing as Registration['pricing']}];
    })});
  }

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ draft: typeof draft | null }>(`${endpoint}/draft`, undefined, controller.signal)
      .then(({ draft: saved }) => {
        if (controller.signal.aborted) return;
        setDraft(saved ?? undefined);
        if (saved) requestId.current = saved.requestId;
        setDraftLoaded(true);
      }).catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<Page>(listEndpoint, undefined, controller.signal).then((page) => { if (!controller.signal.aborted) setResults(page); }).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [listEndpoint]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The request could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  function save(data: Record<string, unknown>) {
    void run(async () => {
      requestId.current ||= crypto.randomUUID();
      const item = await apiRequest<Registration>(endpoint, { body: { ...data, requestId: requestId.current, ...((enquiry?.id ?? draft?.enquiryId) && { enquiryId: enquiry?.id ?? draft?.enquiryId }) } });
      setResults(await apiRequest<Page>(listEndpoint));
      setMessage(`Registration ${item.reference} saved.`);
      setEnquiry(undefined);
      setDraft(undefined);
      setDeskRecord(item);
      setCreating(false);
    });
  }

  function issue(item: Registration) {
    void run(async () => {
      const issued = await apiRequest<Registration>(`${itemEndpoint(item)}/card`, { method: 'POST' });
      setResults(await apiRequest<Page>(listEndpoint));
      setMessage(`Student card issued for ${issued.reference}.`);
      setCard(await apiRequest<StudentCardData>(`${itemEndpoint(issued)}/card`));
    });
  }

  function openDmt(item: Registration) {
    void run(async () => {
      const [record, caseRecord] = await Promise.all([
        apiRequest<DmtRecord>(`${itemEndpoint(item)}/dmt`),
        apiRequest<DmtCase>(`${itemEndpoint(item)}/dmt/case`),
      ]);
      setCard(null);
      setDmt({ item, record, caseRecord });
    });
  }

  function saveDmt(update: Pick<DmtRecord, 'revision' | 'details'> & DmtSubmissionOptions) {
    if (!dmt) return;
    void run(async () => {
      await apiRequest<DmtRecord>(`${itemEndpoint(dmt.item)}/dmt`, { body: update });
      setMessage(`DMT record saved for ${dmt.item.reference}.`);
      setDmt({ ...dmt, record: await apiRequest<DmtRecord>(`${itemEndpoint(dmt.item)}/dmt`) });
      setResults(await apiRequest<Page>(listEndpoint));
    });
  }

  function saveCase(workflow: DmtCase['workflow'] & DmtSubmissionOptions) {
    if (!dmt) return;
    void run(async () => {
      const saved = await apiRequest<DmtCase['workflow']>(`${itemEndpoint(dmt.item)}/dmt/case`, { body: workflow });
      setDmt({ ...dmt, caseRecord: { ...dmt.caseRecord, workflow: saved } });
      setResults(await apiRequest<Page>(listEndpoint));
      setMessage(`Paperwork and licence details saved for ${dmt.item.reference}.`);
    });
  }

  function sendExamSms(notice: ExamNotice) {
    if (!dmt) return;
    void run(async () => {
      const { status } = await apiRequest<{ status: 'sending' | 'accepted' | 'rejected' | 'unknown' }>(
        `${itemEndpoint(dmt.item)}/dmt/sms`, { body: notice },
      );
      const messages = {
        sending: 'The SMS request is being processed.',
        accepted: 'Text.lk accepted the SMS request.',
        rejected: 'Text.lk rejected the SMS request. Check the provider account before contacting the learner.',
        unknown: 'SMS status is uncertain. Check the Text.lk dashboard before sending another message.',
      };
      setDmt({ ...dmt, caseRecord: await apiRequest<DmtCase>(`${itemEndpoint(dmt.item)}/dmt/case`) });
      setMessage(owner ? messages[status] : status === 'accepted' ? 'SMS request accepted.' : status === 'sending' ? 'The SMS request is being processed.' : 'SMS could not be confirmed. Contact the administrator.');
    });
  }

  function older() {
    void run(async () => {
      if (!results?.nextBefore) return;
      const page = await apiRequest<Page>(`${listEndpoint}${query ? '&' : '?'}before=${results.nextBefore}`);
      setResults({ items: [...results.items, ...page.items], nextBefore: page.nextBefore });
    });
  }

  return (
    <div className="office-form">
      {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
      {message && <p className="office-notice" role="status">{message}</p>}
      {branchId !== 'all' && canWrite && !creating && !draft && !deskRecord && !report && !dmt && !details && !reviews && <EnquiryDesk endpoint={`/branches/${branchId}/front-desk/enquiries`} onConvert={(item) => {
        requestId.current = crypto.randomUUID();
        setEnquiry(item);
        setCard(null);
        setCreating(true);
      }} />}
      {reviews ? <RegistrationReviews branches={branches} endpoint={endpoint+'/change-requests'} onClose={()=>setReviews(false)} onSaved={()=>void apiRequest<Page>(listEndpoint).then(setResults)} /> : details ? <RegistrationDetails key={details.id} endpoint={itemEndpoint(details)} branches={branches} owner={owner} onClose={closePanel} onSaved={updateDetailRow} /> : deskRecord ? <LearnerDeskRecord endpoint={`/branches/${deskRecord.branchId}/front-desk/learners/${deskRecord.id}`}
        reference={deskRecord.reference} branchName={deskRecord.branchName} canWrite={canWrite} onClose={() => setDeskRecord(undefined)} /> : report ? <LearningProgress name={report.name} report={report.data} onClose={() => setReport(null)} /> : dmt ? (
        <>
        <DmtCasePanel key={dmt.caseRecord.workflow.revision} record={dmt.caseRecord} busy={busy} onSave={saveCase}
          onDocuments={() => setDeskRecord(dmt.item)} />
        <DmtEditor key={dmt.record.revision} record={dmt.record} learnerName={dmt.item.fullName} vehicleClasses={dmt.item.vehicleClasses} busy={busy} onSave={saveDmt} onSendSms={sendExamSms}
          onClose={() => { setDmt(null); setError(''); }} />
        <DmtUpdateHistory endpoint={`${itemEndpoint(dmt.item)}/dmt/updates`} refreshKey={`${dmt.record.revision}:${dmt.caseRecord.workflow.revision}`}/>
        </>
      ) : creating ? (
        <>
          <div className="section-heading">
            <h2><LocalText text={"Application for a trainee"} /></h2>
            <button type="button" className="button-primary" disabled={busy} onClick={() => { setCreating(false); setError(''); }}><LocalText text={"Back to registrations"} /></button>
          </div>
          {canManageDmt && <label className="office-field"><span><LocalText text="Registration branch" /></span><select value={formBranch} disabled={busy || !!enquiry} onChange={event=>{setDraftLoaded(false);setDraft(undefined);requestId.current='';setFormBranch(event.target.value);}}>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>}
          {draftLoaded && <TraineeApplication key={formBranch} branchId={formBranch} save={save} busy={busy} enquiry={enquiry} draft={draft?.values} onDraft={(values) => void run(async () => {
            requestId.current ||= crypto.randomUUID();
            const next = { requestId: requestId.current, enquiryId: enquiry?.id ?? draft?.enquiryId, values };
            await apiRequest(`${endpoint}/draft`, { body: next });
            setDraft(next);
            setCreating(false);
          })} />}
        </>
      ) : (
        <section className="card office-section">
          <div className="section-heading">
            <h2>{canWrite ? 'Branch register' : 'Branch DMT cases'}</h2>
            <button type="button" className="button-primary" disabled={!results || !draftLoaded || busy} onClick={() => {
              requestId.current = draft?.requestId ?? crypto.randomUUID();
              setCard(null);
              if (!draft) setEnquiry(undefined);
              setMessage('');
              setCreating(true);
            }}><FilePlus2 size={17} /> <LocalText text={draft ? "Resume draft" : "New registration"} /></button>
          </div>
          {owner && <button type="button" className="dmt-secondary" onClick={()=>setReviews(true)}><LocalText text="Student change approvals" /></button>}
          {draft && <button type="button" className="dmt-secondary" disabled={busy} onClick={() => {
            if (!window.confirm(translateInterface('Discard this saved application draft?'))) return;
            void run(async () => {
              await apiRequest(`${endpoint}/draft`, { body: { discard:true } });
              setDraft(undefined);
              setEnquiry(undefined);
              requestId.current = '';
            });
          }}><LocalText text="Discard saved draft" /></button>}
          <form className="registration-search office-form" onSubmit={(event)=>{
            event.preventDefault(); setResults(null); setCard(null); setError(''); setApplied({...filters,search:filters.search.trim()});
            if (JSON.stringify(applied)===JSON.stringify({...filters,search:filters.search.trim()})) void apiRequest<Page>(listEndpoint).then(setResults).catch((failure:Error)=>setError(failure.message));
          }}>
            <div className="registration-search-row">
              <label className="office-field"><span><LocalText text="Search learners" /></span><input value={filters.search} onChange={(event)=>setFilters({...filters,search:event.target.value})} maxLength={160} placeholder={translateInterface('Name, registration number, phone or NIC')} /></label>
              <button className="button-primary" type="submit"><Search size={17}/><LocalText text="Search" /></button>
              <button className="dmt-secondary" type="button" aria-expanded={showFilters} onClick={()=>setShowFilters(!showFilters)}><SlidersHorizontal size={17}/><LocalText text="Filters" /></button>
            </div>
            {showFilters && <div className="office-fields">
              <label className="office-field"><span><LocalText text="Vehicle class" /></span><select value={filters.vehicleClass} onChange={(event)=>setFilters({...filters,vehicleClass:event.target.value})}><option value="">{translateInterface('All classes')}</option>{classes.map(({code,label})=><option key={code} value={code}>{code} · {label}</option>)}</select></label>
              <label className="office-field"><span><LocalText text="Theory medium" /></span><select value={filters.medium} onChange={(event)=>setFilters({...filters,medium:event.target.value})}><option value="">{translateInterface('All languages')}</option><option value="si">සිංහල</option><option value="en">English</option><option value="ta">தமிழ்</option></select></label>
              <label className="office-field"><span><LocalText text="Student card status" /></span><select value={filters.card} onChange={(event)=>setFilters({...filters,card:event.target.value})}><option value="">{translateInterface('All statuses')}</option><option value="issued">{translateInterface('Issued')}</option><option value="pending">{translateInterface('Card pending')}</option></select></label>
              <label className="office-field"><span><LocalText text="Registered from" /></span><input type="date" value={filters.from} max={filters.to || undefined} onChange={(event)=>setFilters({...filters,from:event.target.value})}/></label>
              <label className="office-field"><span><LocalText text="Registered to" /></span><input type="date" value={filters.to} min={filters.from || undefined} onChange={(event)=>setFilters({...filters,to:event.target.value})}/></label>
            </div>}
            {Object.values(applied).some(Boolean) && <button className="dmt-secondary" type="button" onClick={()=>{setFilters(blankFilters);setApplied(blankFilters);setResults(null);setCard(null);setError('');}}><LocalText text="Clear filters" /></button>}
          </form>
          {canManageDmt && <div className="staff-segments" role="group" aria-label={translateInterface("DMT queue")}>
            {queues.map(([key,label]) => <button key={key} type="button" aria-pressed={queue === key} disabled={busy}
              onClick={() => { if (queue !== key) { setResults(null); setCard(null); setError(''); setQueue(key); } }}><LocalText text={label} /></button>)}
          </div>}
          {results ? (
            results.items.length ? (
              <ul className="staff-list registration-list">
                {results.items.map((item) => <li key={item.id} id={`registration-row-${item.id}`}>
                  <div className="registration-row-overview"><div><strong>{item.fullName}</strong><span>{item.branchName} · {item.reference} · {item.vehicleClasses} · {item.registeredOn}</span>{item.pricing && canWrite && <span>{item.pricing.label} · {lkr(item.pricing.total)}</span>}
                    {item.dmt && <span>{item.dmt.licenceIssuedOn ? `Licence issued ${item.dmt.licenceIssuedOn}` : `Paperwork · ${item.dmt.paperwork}`}
                      {item.dmt.missingDocuments > 0 ? ` · ${item.dmt.missingDocuments} missing` : ' · Documents complete'}
                      {item.dmt.updatedAt && <> · <LocalText text="Last updated" /> {new Date(item.dmt.updatedAt).toLocaleString('en-LK', { timeZone:'Asia/Colombo' })}</>}
                      {item.dmt.followUpOn && ` · Follow up ${item.dmt.followUpOn}`}</span>}</div>
                    {item.progressStage && <LearnerProgress stage={item.progressStage} />}
                  </div>
                  <div className="registration-row-actions">
                    <button type="button" className="dmt-secondary" data-list-return-focus onClick={event=>{markLearner(item.id,event.currentTarget);setCard(null);setDetails(item);}}><LocalText text="View student details" /></button>
                    <button type="button" className="dmt-secondary" onClick={event => { markLearner(item.id,event.currentTarget);setCard(null); setDeskRecord(item); }}><LocalText text={"Documents & payments"} /></button>
                    <button type="button" className="dmt-secondary" disabled={busy} onClick={event => {markLearner(item.id,event.currentTarget);void run(async () => {
                      const data = await apiRequest<ProgressReport>(`${itemEndpoint(item)}/learning`);
                      setCard(null);
                      setReport({ name: item.fullName, data });
                    });}}><LocalText text={"Learning progress"} /></button>
                    <a className="dmt-secondary" href={apiDownloadUrl(`${itemEndpoint(item)}/report.pdf`)}><LocalText text="Download student report (PDF)" /></a>
                    <Link className="dmt-secondary" href={`/staff/training?branch=${item.branchId}&learner=${item.id}`}><LocalText text={"Training"} /></Link>
                    {canManageDmt && <button type="button" className="dmt-secondary" disabled={busy} onClick={event => {markLearner(item.id,event.currentTarget);openDmt(item);}}><LocalText text={queue === "arrange" ? "Schedule exam" : queue === "results" ? "Enter exam result" : "Open DMT case"} /></button>}
                    {item.cardIssuedAt ? <button type="button" className="button-primary" disabled={busy} onClick={() => void run(async () => {
                      setCard(await apiRequest<StudentCardData>(`${itemEndpoint(item)}/card`));
                    })}><LocalText text={"View card"} /></button> :
                      canWrite ? <button type="button" className="button-primary" disabled={busy} onClick={() => issue(item)}><LocalText text={"Issue student card"} /></button> :
                      <span className="operations-status" data-tone="pending"><LocalText text={"Card pending"} /></span>}
                  </div>
                </li>)}
              </ul>
            ) : <p><LocalText text={"No registrations match this view."} /></p>
          ) : !error && <p role="status"><LocalText text={"Loading registrations…"} /></p>}
          {results?.nextBefore && <button type="button" className="button-primary" disabled={busy} onClick={older}><LocalText text={"Load older registrations"} /></button>}
        </section>
      )}
      {card?.cardIssuedAt && (
        <section ref={cardElement} tabIndex={-1} className="card office-section student-card" aria-label={translateInterface("Issued student card")}>
          <div className="section-heading">
            <h2><LocalText text={"Student card"} /></h2>
            <button type="button" className="button-primary card-print" onClick={() => window.print()}><LocalText text={"Print card"} /></button>
          </div>
          <StudentCard card={card} />
        </section>
      )}
    </div>
  );
}
