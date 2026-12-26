'use client';

import { LocalText, useLocale } from '../localization/locale';

import { CalendarDays, CarFront, Check, ClipboardCheck, Clock3, CornerUpRight, Fuel, Gauge, GitFork, Package, Power, Route, ScanLine, Signpost, Truck, Undo2, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { DrivingHistory, LiveDriving, TopicOptions } from './driving-periods';
import { apiDownloadUrl, apiRequest } from '../../lib/api';
import { BranchPicker, OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { NotebookSession } from './notebook-session';
import { AttendanceScanner } from './attendance-scanner';
import { slotTime, type Booking, type Plan, type TopicGroup } from './training-data';
import './training.css';

type Branch = { id: string; name: string };
type Account = WorkspaceAccount & { id: string };
type BranchTraining = {
  slots: { id: string; startsAt: string; instructor: string; booked: number; capacity: number }[];
  bookings: Booking[];
  instructors: { id: string; name: string; classCodes?:string[] }[];
  vehicles: { id: string; plate: string; classCode: string }[];
  topicsByClass: Record<string, string[]>;
  topicGroupsByClass?:Record<string,TopicGroup[]>;
};
type Run = (work: () => Promise<void>, message: string) => Promise<void>;

export function StaffTraining() {
  const { t: translateInterface } = useLocale();
  const [account, setAccount] = useState<Account>();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branch, setBranch] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      apiRequest<Account>('/staff/me', undefined, controller.signal),
      apiRequest<Branch[]>('/staff/branches', undefined, controller.signal),
    ]).then(([account, branches]) => {
      setAccount(account);
      setBranches(branches);
      const requested = account.role === 'front_desk' ? null : new URLSearchParams(window.location.search).get('branch');
      setBranch(branches.find(({ id }) => id === requested)?.id ?? branches[0]?.id ?? '');
    }).catch((error: Error) => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, []);

  return <OperationsShell account={account} loading={!account && !error} title={translateInterface("Practical training")} description="Manage availability, bookings and attendance."
    tools={!!branches.length && <BranchPicker branches={branches} value={branch} onChange={setBranch} fixed={account?.role === 'front_desk'} />}>
    {account?.role === 'owner' && <p><Link href="/staff/training/curriculum" className="dmt-secondary"><LocalText text={"Configure lesson topics"} /></Link></p>}
    {error ? <p role="alert">{translateInterface(error)} <Link href="/login"><LocalText text={"Sign in"} /></Link></p> :
      account ? branch ? <BranchWorkspace key={branch} branch={branch} account={account} branchName={branches.find(({ id }) => id === branch)?.name ?? ''} /> : <p><LocalText text={"No assigned branches."} /></p> :
        <p role="status"><LocalText text={"Opening practical training…"} /></p>}
  </OperationsShell>;
}

function BranchWorkspace({ branch, branchName, account }: { branch: string; branchName: string; account: Account }) {
  const { t: translateInterface } = useLocale();
  const [data, setData] = useState<BranchTraining>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<{ student: string; finished: boolean }>();
  const [attendance, setAttendance] = useState<Booking>();
  const [notebook,setNotebook]=useState<{booking?:Booking}>();
  const canNotebook=account.role!=='instructor';
  const office = account.role !== 'instructor';
  const [view, setView] = useState<'schedule' | 'availability' | 'learners'>(() =>
    office && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('learner') ? 'learners' : 'schedule');
  const [sessionFilter, setSessionFilter] = useState<'active' | 'completed' | 'cancelled'>('active');
  const [todayOnly, setTodayOnly] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('today'));
  const [editingSlot, setEditingSlot] = useState<string>();
  const refresh = useCallback(async (signal?: AbortSignal) => {
    setData(await apiRequest<BranchTraining>(`/staff/training?branch=${branch}`, undefined, signal));
  }, [branch]);

  useEffect(() => {
    const controller = new AbortController();
    function load() {
      if (document.visibilityState === 'visible') {
        void refresh(controller.signal).catch((error: Error) => {
          if (!controller.signal.aborted) setError(error.message);
        });
      }
    }
    load();
    const interval = window.setInterval(load, 10000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [refresh]);

  const run: Run = async (work, message) => {
    setBusy(true);
    setError('');
    setNotice('');
    try { await work(); setNotice(message); }
    catch (error) { setError(error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  };

  const localDate = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Colombo' });
  const today = localDate.format(new Date());
  const visibleBookings = data?.bookings.filter((booking) => {
    if (todayOnly && localDate.format(new Date(booking.startsAt)) !== today) return false;
    return sessionFilter === 'cancelled' ? booking.cancelled :
      !booking.cancelled && Boolean(booking.completed) === (sessionFilter === 'completed');
  }) ?? [];

  return <div className="training-stack">
    {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
    {confirmation && <dialog ref={(element) => { if (element && !element.open) element.showModal(); }}
      className="training-confirmation" onCancel={() => setConfirmation(undefined)}>
      <h2><LocalText text={confirmation.finished ? 'Lesson completed.' : 'Attendance recorded. Lesson started.'} /></h2>
      <p>{confirmation.student}</p>
      <button className="button-primary" type="button" onClick={() => setConfirmation(undefined)}><LocalText text="Done" /></button>
    </dialog>}
    {notice && <p className="office-notice" role="status">{translateInterface(notice)}</p>}
    {data && <>
      {canNotebook && !notebook && <button type="button" className="button-primary" onClick={()=>setNotebook({})}><ClipboardCheck size={18}/><LocalText text="Record notebook session"/></button>}
      {notebook && <NotebookSession key={notebook.booking?.id??'new'} branch={branch} data={data} busy={busy} initial={notebook.booking} onClose={()=>setNotebook(undefined)} onSave={body=>void run(async()=>{await apiRequest('/staff/training/notebook',{body});setNotebook(undefined);setSessionFilter('completed');await refresh();},'Notebook session recorded.')}/>}
      <section className="staff-feature-banner">
        <div><span>{branchName}</span><h2>{translateInterface(office ? 'Branch training schedule' : 'Your training schedule')}</h2>
          <p><LocalText text={"Check bookings, publish availability and record lesson attendance."} /></p></div>
        <span className="staff-feature-mark"><CalendarDays size={30} aria-hidden="true" /></span>
      </section>
      <div className="staff-metrics">
        <div><CalendarDays size={19} aria-hidden="true" /><strong>{data.bookings.filter(({ started, completed, cancelled }) => !started && !completed && !cancelled).length}</strong><span><LocalText text={"Booked"} /></span></div>
        <div><Clock3 size={19} aria-hidden="true" /><strong>{data.bookings.filter(({ started, completed }) => started && !completed).length}</strong><span><LocalText text={"In progress"} /></span></div>
        <div><ClipboardCheck size={19} aria-hidden="true" /><strong>{data.bookings.filter(({ completed }) => completed).length}</strong><span><LocalText text={"Completed in 30 days"} /></span></div>
      </div>
      <div className="staff-segments" role="group" aria-label={translateInterface("Training workspace")}>
        <button type="button" aria-pressed={view === 'schedule'} onClick={() => setView('schedule')}><LocalText text={"Schedule"} /></button>
        <button type="button" aria-pressed={view === 'availability'} onClick={() => { setView('availability'); setAttendance(undefined); }}><LocalText text={"Availability"} /></button>
        {office && <button type="button" aria-pressed={view === 'learners'} onClick={() => { setView('learners'); setAttendance(undefined); }}><LocalText text={"Assignments"} /></button>}
      </div>
      {office && view === 'learners' && <LearnerPlan branch={branch} data={data} run={run} busy={busy} />}
      {view === 'availability' && <div className="training-grid">
        <form className="card office-section training-stack" onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const body = { branch, date: fields.get('date'), hour: Number(fields.get('hour')), capacity: Number(fields.get('capacity')),
            ...(office && { instructor: fields.get('instructor') }) };
          void run(async () => {
            await apiRequest('/staff/training/slots', { body });
            await refresh();
          }, 'Availability published.');
        }}>
          <h2 className="heading-with-icon"><CalendarDays size={20} /> <LocalText text={"Publish availability"} /></h2>
          {office && <Field label="Instructor"><select name="instructor" required defaultValue="">
            <option value=""><LocalText text={"Choose an instructor"} /></option>
            {data.instructors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></Field>}
          <Field label="Date"><input type="date" name="date" required /></Field>
          <Field label="Start time · Sri Lanka"><select name="hour" required defaultValue="">
            <option value=""><LocalText text={"Choose a one-hour slot"} /></option>
            {Array.from({length:24}, (_, hour) => <option value={hour} key={hour}>{String(hour).padStart(2, '0')}:00</option>)}
          </select></Field>
          <Field label="Maximum students"><input type="number" name="capacity" min="1" max="30" defaultValue="1" required /></Field>
          <button className="button-primary" disabled={busy}><LocalText text={"Publish slot"} /></button>
        </form>
        <section className="card office-section training-stack">
          <h2><LocalText text={"Published slots"} /></h2>
          {!data.slots.length && <p><LocalText text={"No upcoming slots."} /></p>}
          {data.slots.map((slot) => <article className="training-session training-stack" key={slot.id}>
            <strong>{slotTime(slot.startsAt)}</strong>
            <p>{slot.instructor} · {slot.booked}/{slot.capacity} <LocalText text={"places booked"} /></p>
            <div className="training-slot-actions">
              <button type="button" className="training-link-button" aria-expanded={editingSlot === slot.id} disabled={busy}
                onClick={() => setEditingSlot(editingSlot === slot.id ? undefined : slot.id)}><LocalText text={"Reschedule slot"} /></button>
              <button type="button" className="training-link-button" disabled={busy} onClick={() => {
                if (!window.confirm(`Cancel this entire slot and release ${slot.booked} booking(s)?`)) return;
                void run(async () => {
                  await apiRequest(`/staff/training/slots/${slot.id}/cancel`, { method: 'POST' });
                  await refresh();
                }, 'Slot cancelled. Booked lesson credits were returned.');
              }}><LocalText text={"Cancel slot"} /></button>
            </div>
            {editingSlot === slot.id && <form className="training-stack" onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void run(async () => {
                await apiRequest(`/staff/training/slots/${slot.id}/reschedule`, { body: { date: form.get('date'), hour: Number(form.get('hour')) } });
                setEditingSlot(undefined);
                await refresh();
              }, 'Slot rescheduled for all booked students.');
            }}>
              <Field label="New date"><input type="date" name="date" required /></Field>
              <Field label="New start time · Sri Lanka"><select name="hour" required defaultValue="">
                <option value=""><LocalText text={"Choose a one-hour slot"} /></option>
                {Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00</option>)}
              </select></Field>
              <button className="button-primary" disabled={busy}><LocalText text={"Move entire slot"} /></button>
            </form>}
          </article>)}
        </section>
      </div>}
      {view === 'schedule' && <section id="practical-sessions" className="card office-section training-stack">
        <h2><LocalText text={"Practical sessions"} /></h2>
        <div className="staff-segments" role="group" aria-label={translateInterface("Filter practical sessions")}>
          <button type="button" aria-pressed={sessionFilter === 'active'} onClick={() => setSessionFilter('active')}><LocalText text={"Active"} /></button>
          <button type="button" aria-pressed={sessionFilter === 'completed'} onClick={() => { setSessionFilter('completed'); setAttendance(undefined); }}><LocalText text={"Completed"} /></button>
          <button type="button" aria-pressed={sessionFilter === 'cancelled'} onClick={() => { setSessionFilter('cancelled'); setAttendance(undefined); }}><LocalText text={"Cancelled"} /></button>
        </div>
        <label className="office-check"><input type="checkbox" checked={todayOnly} onChange={(event) => setTodayOnly(event.target.checked)} /> <LocalText text="Lessons today" /></label>
        {!visibleBookings.length && <p className="staff-session-empty"><LocalText text={"No"} /> {sessionFilter} <LocalText text={"sessions."} /></p>}
        {visibleBookings.map((booking) => <article className="training-session staff-session-card training-stack" key={booking.id}>
          <div className="staff-session-heading"><h3>{booking.student}</h3><span data-completed={Boolean(booking.completed)}>{translateInterface(booking.cancelled ? 'Cancelled' : booking.completed ? 'Completed' : booking.started ? 'In progress' : booking.moved ? 'Rescheduled' : 'Booked')}</span></div>
          {booking.registrationId && <a className="dmt-secondary" href={apiDownloadUrl(`/branches/${branch}/registrations/${booking.registrationId}/report.pdf`)}><LocalText text="Download student report (PDF)" /></a>}
          <strong>{slotTime(booking.startsAt)}</strong>
          {Boolean(booking.manual) && <p><LocalText text="Recorded from notebook"/> · {booking.actualStart&&slotTime(booking.actualStart)} – {booking.actualEnd&&slotTime(booking.actualEnd)}</p>}
          {canNotebook && !booking.completed && !booking.cancelled && <button type="button" className="dmt-secondary" onClick={()=>setNotebook({booking})}><LocalText text="Record from notebook"/></button>}
          <p>{booking.instructor} · {booking.vehicle} <LocalText text={"· Class"} /> {booking.classCode}</p>
          {!booking.completed && !booking.cancelled && <label className="office-field"><span><LocalText text="Planned lesson topic" /></span>
            <select disabled={busy} value={booking.plannedTopic??''} onChange={event=>{const topic=event.target.value||null;void run(async()=>{await apiRequest(`/staff/training/bookings/${booking.id}/topic`,{body:{topic}});await refresh();},'Lesson topic saved.');}}>
              <option value=""><LocalText text="Select topic" /></option><TopicOptions topics={data.topicsByClass[booking.classCode]??[]} groups={data.topicGroupsByClass?.[booking.classCode]}/>
            </select></label>}
          {booking.completed ? <><p><LocalText text={"Score"} /> {booking.score===null?translateInterface('Not recorded'):`${booking.score}/100`} · {booking.topics?.join(', ')}</p>{booking.comments && <p>{booking.comments}</p>}{(account.role==='owner' || account.role==='instructor') && <DrivingHistory booking={booking} />}</> :
            !booking.cancelled && Boolean(booking.canScan) && (account.role === 'owner' || account.id === booking.instructorId) && <>
              {(!booking.started || !!booking.periods?.length) && <LiveDriving booking={booking} topics={data.topicsByClass[booking.classCode]??[]} groups={data.topicGroupsByClass?.[booking.classCode]} busy={busy}
                blocked={data.bookings.some(other=>other.id!==booking.id && (other.vehicleId===booking.vehicleId || other.instructorId===booking.instructorId) && other.periods?.some(period=>!period.endedAt))}
                onAction={body=>void run(async()=>{await apiRequest(`/staff/training/bookings/${booking.id}/driving`,{body});await refresh();},'Driving record saved.')}/>}
              {Boolean(booking.started && !booking.periods?.length) && <><button type="button" className="button-primary" disabled={busy} onClick={() => setAttendance(attendance?.id === booking.id ? undefined : booking)}>
                <ScanLine size={18} /> {translateInterface(attendance?.id === booking.id ? 'Close scanner' : booking.started ? 'Scan student ID to finish' : 'Scan student ID to start')}
              </button>
              {attendance?.id === booking.id && <RecordAttendance booking={booking} topics={data.topicsByClass[booking.classCode] ?? []} busy={busy} onSubmit={(body) => void run(async () => {
                await apiRequest(`/staff/training/bookings/${booking.id}/scan`, { body });
                setConfirmation({ student: booking.student, finished: Boolean(booking.started) });
                setAttendance(undefined);
                await refresh();
              }, booking.started ? 'Lesson completed.' : 'Attendance recorded. Lesson started.')} />}</>}
            </>}
        </article>)}
      </section>}
    </>}
  </div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="office-field"><span><LocalText text={label} /></span>{children}</label>;
}

function LearnerPlan({ branch, data, run, busy }: { branch: string; data: BranchTraining; run: Run; busy: boolean }) {
  const [id, setId] = useState('');
  const [plan, setPlan] = useState<{ id: string; classes: Plan[] }>();
  const [learners, setLearners] = useState<{ id: string; fullName: string; reference: string }[]>([]);
  const load = useCallback(async (id: string) => {
    const classes = await apiRequest<Plan[]>(`/staff/training/plan/${id}?branch=${branch}`);
    setPlan({ id, classes });
  }, [branch]);

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ items: typeof learners }>(`/branches/${branch}/registrations`, undefined, controller.signal).then(({ items }) => {
      setLearners(items);
      const requested = new URLSearchParams(window.location.search).get('learner');
      if (requested && /^[1-9]\d{0,19}$/.test(requested)) {
        setId(requested);
        void load(requested).catch(() => {});
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [branch, load]);

  function update(event: FormEvent<HTMLFormElement>, classCode: string, path: 'assignments' | 'credits') {
    event.preventDefault();
    if (!plan) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const payload = path === 'assignments' ? { instructor: fields.get('instructor'), vehicle: fields.get('vehicle') } :
      { amount: Number(fields.get('amount')), lessons: Number(fields.get('lessons')), receipt: fields.get('receipt') };
    void run(async () => {
      await apiRequest(`/staff/training/${path}`, { body: { registrationId: plan.id, classCode, ...payload } });
      if (path === 'credits') form.reset();
      await load(plan.id);
    }, path === 'assignments' ? 'Assignment saved.' : 'Paid lesson credit recorded.');
  }

  return <section className="card office-section training-stack">
    <h2><LocalText text={"Learner assignment and paid lessons"} /></h2>
    <form className="training-stack" onSubmit={(event) => {
      event.preventDefault();
      const normalized = id.trim().replace(/^RS-0*/i, '');
      if (/^[1-9]\d{0,19}$/.test(normalized)) {
        setPlan(undefined);
        void run(() => load(normalized), 'Training package loaded.');
      }
    }}>
      <Field label="Registration number">
        <input value={id} onChange={(event) => { setId(event.target.value); setPlan(undefined); }} list="training-learners" pattern="([Rr][Ss]\-0*)?[1-9][0-9]{0,19}" placeholder="RS-000123" required />
        <datalist id="training-learners">{learners.map((learner) => <option key={learner.id} value={learner.reference}>{learner.fullName}</option>)}</datalist>
      </Field>
      <button className="button-primary" disabled={busy}><LocalText text={"Load training package"} /></button>
    </form>
    {plan && !plan.classes.length && <p><LocalText text={"This registration has no purchased package on record."} /></p>}
    {plan?.classes.map((item) => <section key={item.code} className="training-session training-stack">
      <h3>{item.label} · {item.remaining} <LocalText text={"available"} /></h3>
      <div className="training-grid">
        <form key={`${item.instructorId}-${item.vehicleId}`} className="training-stack" onSubmit={(event) => update(event, item.code, 'assignments')}>
          <Field label="Assigned instructor"><select name="instructor" defaultValue={item.instructorId ?? ''} required>
            <option value=""><LocalText text={"Choose an instructor"} /></option>
            {data.instructors.filter(instructor=>instructor.classCodes?.includes(item.code) || instructor.id===item.instructorId).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></Field>
          <Field label="Assigned vehicle"><select name="vehicle" defaultValue={item.vehicleId ?? ''} required>
            <option value=""><LocalText text={"Choose a class vehicle"} /></option>
            {data.vehicles.filter(({ classCode }) => classCode === item.code).map(({ id, plate }) => <option key={id} value={id}>{plate}</option>)}
          </select></Field>
          <button className="button-primary" disabled={busy}><LocalText text={"Save assignment"} /></button>
        </form>
        <form className="training-stack" onSubmit={(event) => update(event, item.code, 'credits')}>
          <Field label="Paid extra lessons"><input name="lessons" type="number" min="1" max="200" required /></Field>
          <Field label="Amount received (LKR)"><input name="amount" type="number" min="0.01" max="9999999" step="0.01" required /></Field>
          <Field label="Receipt reference"><input name="receipt" maxLength={100} required /></Field>
          <button className="button-primary" disabled={busy}><LocalText text={"Record paid lessons"} /></button>
        </form>
      </div>
    </section>)}
  </section>;
}

const topicIllustrations: Partial<Record<string, LucideIcon>> = {
  'Vehicle Inspection (Exterior & Interior)': Gauge,
  'Mechanism (Gears, clutch, turbo, air suspension, air brakes, retarder systems & accelerator)': GitFork,
  'Engine Start and Stop': Power,
  'Gas Filling': Fuel,
  'Trailer Attachment and Detachment': Truck,
  'Trailer and Machine Leveling': Truck,
  'Loading and Unloading': Package,
  'Drive and Brake': CarFront,
  'Start and Enter the Road': CornerUpRight,
  'Drive and Parking': CarFront,
  'Reverse (Straight)': Undo2,
  'Reverse (LHS 90°)': Undo2,
  'Roundabouts and City Driving': Signpost,
};

function RecordAttendance({ booking, topics, busy, onSubmit }: { booking: Booking; topics: string[]; busy: boolean; onSubmit: (body: unknown) => void }) {
  const { t: translateInterface } = useLocale();
  const [qr, setQr] = useState('');
  const [scan, setScan] = useState(true);
  const [error, setError] = useState('');
  const receive = useCallback((code: string) => {
    setScan(false);
    if (/^ruwansiri:student:[a-f0-9]{48}$/.test(code)) setQr(code);
    else setError('Scan the booked student’s digital ID.');
  }, []);
  return <form className="training-stack" onSubmit={(event) => {
    event.preventDefault();
    if (!qr) return;
    const fields = new FormData(event.currentTarget);
    const practiced = fields.getAll('topic');
    if (booking.started && !practiced.length) { setError('Select at least one lesson practised.'); return; }
    onSubmit(booking.started ? { action: 'complete', qr, topics: practiced, score: Number(fields.get('score')), comments: fields.get('comments') } : { action: 'start', qr });
  }}>
    {scan ? <AttendanceScanner onCode={receive} /> : <>
      {qr && <p role="status"><LocalText text={"Student ID captured. Confirm this session."} /></p>}
      <button className="training-link-button" type="button" onClick={() => { setQr(''); setError(''); setScan(true); }}><LocalText text={"Scan again"} /></button>
    </>}
    {booking.started && <>
      <fieldset className="training-topics">
        <legend><LocalText text={"Lessons practised"} /></legend>
        <p><LocalText text={"Class"} /> {booking.classCode} · {topics.length ? 'Select all that apply.' : 'Ask the owner to configure lesson topics for this class.'}</p>
        <div className="training-topic-grid">
          {topics.map((topic) => {
            const Illustration = topicIllustrations[topic] ?? Route;
            return <label className="training-topic-card" key={topic}>
              <input type="checkbox" name="topic" value={topic} onChange={() => setError('')} />
              <span className="training-topic-art"><Illustration size={27} aria-hidden="true" /></span>
              <span><LocalText text={topic} /></span>
              <Check className="training-topic-check" size={16} aria-hidden="true" />
            </label>;
          })}
        </div>
      </fieldset>
      <Field label="Overall score (0–100)"><input type="number" name="score" min="0" max="100" required /></Field>
      <Field label="Comments (optional)"><textarea name="comments" maxLength={500} /></Field>
    </>}
    {error && <p role="alert">{translateInterface(error)}</p>}
    <button className="button-primary" disabled={!qr || busy}>{booking.started ? 'Complete session' : 'Confirm lesson start'}</button>
  </form>;
}
