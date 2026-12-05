'use client';

import { CalendarDays, CarFront, Check, ClipboardCheck, Clock3, CornerUpRight, Gauge, GitFork, Route, ScanLine, Signpost, Undo2, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { apiRequest } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { AttendanceScanner } from './attendance-scanner';
import { slotTime, type Booking, type Plan } from './training-data';
import './training.css';

type Branch = { id: string; name: string };
type Account = WorkspaceAccount & { id: string };
type BranchTraining = {
  slots: { id: string; startsAt: string; instructor: string; booked: number }[];
  bookings: Booking[];
  instructors: { id: string; name: string }[];
  vehicles: { id: string; plate: string; classCode: string }[];
  topics: string[];
};
type Run = (work: () => Promise<void>, message: string) => Promise<void>;

export function StaffTraining() {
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
      const requested = new URLSearchParams(window.location.search).get('branch');
      setBranch(branches.find(({ id }) => id === requested)?.id ?? branches[0]?.id ?? '');
    }).catch((error: Error) => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, []);

  return <OperationsShell account={account} title="Practical training" description="Manage availability, bookings and attendance."
    tools={!!branches.length && <label className="office-field"><span>Branch</span><select value={branch} onChange={(event) => setBranch(event.target.value)}>
      {branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>}>
    {error ? <p role="alert">{error} <Link href="/login">Sign in</Link></p> :
      account ? branch ? <BranchWorkspace key={branch} branch={branch} account={account} branchName={branches.find(({ id }) => id === branch)?.name ?? ''} /> : <p>No assigned branches.</p> :
        <p role="status">Opening practical training…</p>}
  </OperationsShell>;
}

function BranchWorkspace({ branch, branchName, account }: { branch: string; branchName: string; account: Account }) {
  const [data, setData] = useState<BranchTraining>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [attendance, setAttendance] = useState<Booking>();
  const office = account.role !== 'instructor';
  const [view, setView] = useState<'schedule' | 'availability' | 'learners'>(() =>
    office && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('learner') ? 'learners' : 'schedule');
  const [sessionFilter, setSessionFilter] = useState<'active' | 'completed'>('active');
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

  return <div className="training-stack">
    {error && <p className="staff-error" role="alert">{error}</p>}
    {notice && <p className="office-notice" role="status">{notice}</p>}
    {data && <>
      <section className="staff-feature-banner">
        <div><span>{branchName}</span><h2>{office ? 'Branch training schedule' : 'Your training schedule'}</h2>
          <p>Check bookings, publish availability and record lesson attendance.</p></div>
        <span className="staff-feature-mark"><CalendarDays size={30} aria-hidden="true" /></span>
      </section>
      <div className="staff-metrics">
        <div><CalendarDays size={19} aria-hidden="true" /><strong>{data.bookings.filter(({ started, completed }) => !started && !completed).length}</strong><span>Booked</span></div>
        <div><Clock3 size={19} aria-hidden="true" /><strong>{data.bookings.filter(({ started, completed }) => started && !completed).length}</strong><span>In progress</span></div>
        <div><ClipboardCheck size={19} aria-hidden="true" /><strong>{data.bookings.filter(({ completed }) => completed).length}</strong><span>Completed in 30 days</span></div>
      </div>
      <div className="staff-segments" role="group" aria-label="Training workspace">
        <button type="button" aria-pressed={view === 'schedule'} onClick={() => setView('schedule')}>Schedule</button>
        <button type="button" aria-pressed={view === 'availability'} onClick={() => { setView('availability'); setAttendance(undefined); }}>Availability</button>
        {office && <button type="button" aria-pressed={view === 'learners'} onClick={() => { setView('learners'); setAttendance(undefined); }}>Assignments</button>}
      </div>
      {office && view === 'learners' && <LearnerPlan branch={branch} data={data} run={run} busy={busy} />}
      {view === 'availability' && <div className="training-grid">
        <form className="card office-section training-stack" onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const body = { branch, date: fields.get('date'), hour: Number(fields.get('hour')),
            ...(office && { instructor: fields.get('instructor') }) };
          void run(async () => {
            await apiRequest('/staff/training/slots', { body });
            await refresh();
          }, 'Availability published.');
        }}>
          <h2 className="heading-with-icon"><CalendarDays size={20} /> Publish availability</h2>
          {office && <Field label="Instructor"><select name="instructor" required defaultValue="">
            <option value="">Choose an instructor</option>
            {data.instructors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></Field>}
          <Field label="Date"><input type="date" name="date" required /></Field>
          <Field label="Start time · Sri Lanka"><select name="hour" required defaultValue="">
            <option value="">Choose a one-hour slot</option>
            {Array.from({length:24}, (_, hour) => <option value={hour} key={hour}>{String(hour).padStart(2, '0')}:00</option>)}
          </select></Field>
          <button className="button-primary" disabled={busy}>Publish slot</button>
        </form>
        <section className="card office-section training-stack">
          <h2>Published slots</h2>
          {!data.slots.length && <p>No upcoming slots.</p>}
          {data.slots.map((slot) => <div className="training-session" key={slot.id}>
            <strong>{slotTime(slot.startsAt)}</strong><p>{slot.instructor} · {slot.booked ? 'Booked' : 'Open'}</p>
            {!slot.booked && <button type="button" className="training-link-button" disabled={busy} onClick={() => void run(async () => {
              await apiRequest(`/staff/training/slots/${slot.id}/withdraw`, { method: 'POST' });
              await refresh();
            }, 'Slot withdrawn.')}>Withdraw</button>}
          </div>)}
        </section>
      </div>}
      {view === 'schedule' && <section className="card office-section training-stack">
        <h2>Practical sessions</h2>
        <div className="staff-segments" role="group" aria-label="Filter practical sessions">
          <button type="button" aria-pressed={sessionFilter === 'active'} onClick={() => setSessionFilter('active')}>Active</button>
          <button type="button" aria-pressed={sessionFilter === 'completed'} onClick={() => { setSessionFilter('completed'); setAttendance(undefined); }}>Completed</button>
        </div>
        {!data.bookings.some(({ completed }) => Boolean(completed) === (sessionFilter === 'completed')) && <p className="staff-session-empty">No {sessionFilter === 'active' ? 'active' : 'completed'} sessions.</p>}
        {data.bookings.filter(({ completed }) => Boolean(completed) === (sessionFilter === 'completed')).map((booking) => <article className="training-session staff-session-card training-stack" key={booking.id}>
          <div className="staff-session-heading"><h3>{booking.student}</h3><span data-completed={Boolean(booking.completed)}>{booking.completed ? 'Completed' : booking.started ? 'In progress' : 'Booked'}</span></div>
          <strong>{slotTime(booking.startsAt)}</strong>
          <p>{booking.instructor} · {booking.vehicle} · Class {booking.classCode}</p>
          {booking.completed ? <><p>Score {booking.score}/100 · {booking.topics?.join(', ')}</p>{booking.comments && <p>{booking.comments}</p>}</> :
            Boolean(booking.canScan) && (account.role === 'owner' || account.id === booking.instructorId) && <>
              <button type="button" className="button-primary" disabled={busy} onClick={() => setAttendance(attendance?.id === booking.id ? undefined : booking)}>
                <ScanLine size={18} /> {attendance?.id === booking.id ? 'Close scanner' : booking.started ? 'Scan to complete' : 'Scan to start'}
              </button>
              {attendance?.id === booking.id && <RecordAttendance booking={booking} topics={data.topics} busy={busy} onSubmit={(body) => void run(async () => {
                await apiRequest(`/staff/training/bookings/${booking.id}/scan`, { body });
                setAttendance(undefined);
                await refresh();
              }, booking.started ? 'Lesson completed.' : 'Attendance recorded. Lesson started.')} />}
            </>}
        </article>)}
      </section>}
    </>}
  </div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="office-field"><span>{label}</span>{children}</label>;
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
    <h2>Learner assignment and paid lessons</h2>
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
      <button className="button-primary" disabled={busy}>Load training package</button>
    </form>
    {plan && !plan.classes.length && <p>This registration has no purchased package on record.</p>}
    {plan?.classes.map((item) => <section key={item.code} className="training-session training-stack">
      <h3>{item.label} · {item.remaining} available</h3>
      <div className="training-grid">
        <form key={`${item.instructorId}-${item.vehicleId}`} className="training-stack" onSubmit={(event) => update(event, item.code, 'assignments')}>
          <Field label="Assigned instructor"><select name="instructor" defaultValue={item.instructorId ?? ''} required>
            <option value="">Choose an instructor</option>
            {data.instructors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></Field>
          <Field label="Assigned vehicle"><select name="vehicle" defaultValue={item.vehicleId ?? ''} required>
            <option value="">Choose a class vehicle</option>
            {data.vehicles.filter(({ classCode }) => classCode === item.code).map(({ id, plate }) => <option key={id} value={id}>{plate}</option>)}
          </select></Field>
          <button className="button-primary" disabled={busy}>Save assignment</button>
        </form>
        <form className="training-stack" onSubmit={(event) => update(event, item.code, 'credits')}>
          <Field label="Paid extra lessons"><input name="lessons" type="number" min="1" max="200" required /></Field>
          <Field label="Amount received (LKR)"><input name="amount" type="number" min="0.01" max="9999999" step="0.01" required /></Field>
          <Field label="Receipt reference"><input name="receipt" maxLength={100} required /></Field>
          <button className="button-primary" disabled={busy}>Record paid lessons</button>
        </form>
      </div>
    </section>)}
  </section>;
}

const topicIllustrations: Partial<Record<string, LucideIcon>> = {
  Dashboard: Gauge,
  'Gears, clutch, brake and accelerator': GitFork,
  'Start, drive and brake': CarFront,
  Turns: CornerUpRight,
  'Drive on the road': Route,
  'Reverse (straight and turn)': Undo2,
  'Road signals': Signpost,
};

function RecordAttendance({ booking, topics, busy, onSubmit }: { booking: Booking; topics: string[]; busy: boolean; onSubmit: (body: unknown) => void }) {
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
      {qr && <p role="status">Student ID captured. Confirm this session.</p>}
      <button className="training-link-button" type="button" onClick={() => { setQr(''); setError(''); setScan(true); }}>Scan again</button>
    </>}
    {booking.started && <>
      <fieldset className="training-topics">
        <legend>Lessons practised</legend>
        <p>Select all that apply.</p>
        <div className="training-topic-grid">
          {topics.map((topic) => {
            const Illustration = topicIllustrations[topic] ?? Route;
            return <label className="training-topic-card" key={topic}>
              <input type="checkbox" name="topic" value={topic} onChange={() => setError('')} />
              <span className="training-topic-art"><Illustration size={27} aria-hidden="true" /></span>
              <span>{topic}</span>
              <Check className="training-topic-check" size={16} aria-hidden="true" />
            </label>;
          })}
        </div>
      </fieldset>
      <Field label="Overall score (0–100)"><input type="number" name="score" min="0" max="100" required /></Field>
      <Field label="Comments (optional)"><textarea name="comments" maxLength={500} /></Field>
    </>}
    {error && <p role="alert">{error}</p>}
    <button className="button-primary" disabled={!qr || busy}>{booking.started ? 'Complete session' : 'Confirm lesson start'}</button>
  </form>;
}
