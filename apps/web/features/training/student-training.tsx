'use client';

import { ArrowRight, CalendarDays, CarFront, Check, ChevronDown, Clock3, MapPin, QrCode, UserRound } from 'lucide-react';
import { DigitalId } from '../identity/digital-id';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { slotTime, type Booking, type Plan } from './training-data';
import './student-training.css';

type Slot = { id: string; classCode: string; startsAt: string };
type Training = { plan: Plan[]; slots: Slot[]; bookings: Booking[] };
const zone = { timeZone: 'Asia/Colombo' };
const dayKey = new Intl.DateTimeFormat('en-CA', { ...zone, year: 'numeric', month: '2-digit', day: '2-digit' });
const weekday = new Intl.DateTimeFormat('en-LK', { ...zone, weekday: 'short' });
const dayLabel = new Intl.DateTimeFormat('en-LK', { ...zone, day: 'numeric', month: 'short' });
const timeLabel = new Intl.DateTimeFormat('en-LK', { ...zone, hour: 'numeric', minute: '2-digit' });

function SlotPicker({ slots, busy, onBook }: { slots: Slot[]; busy: boolean; onBook: (slot: string) => void }) {
  const [selectedDay, setDay] = useState('');
  const [selectedSlot, setSlot] = useState('');
  const days = [...new Map(slots.map(({ startsAt }) => [dayKey.format(new Date(startsAt)), startsAt])).entries()];
  const day = days.some(([key]) => key === selectedDay) ? selectedDay : days[0]?.[0];
  const times = slots.filter(({ startsAt }) => dayKey.format(new Date(startsAt)) === day);
  const selected = times.find(({ id }) => id === selectedSlot);

  if (!slots.length) return <p className="practical-empty">No times are available right now. Check back when your instructor publishes more.</p>;
  return <div className="practical-picker">
    <strong>Choose a date</strong>
    <div className="practical-days" role="group" aria-label="Available dates · Sri Lanka">
      {days.map(([key, startsAt]) => <button key={key} type="button" aria-pressed={day === key} onClick={() => { setDay(key); setSlot(''); }}>
        <small>{weekday.format(new Date(startsAt))}</small><strong>{dayLabel.format(new Date(startsAt))}</strong>
      </button>)}
    </div>
    <strong>Choose a time <small className="practical-muted">· Sri Lanka</small></strong>
    <div className="practical-times" role="group" aria-label="Available times · Sri Lanka">
      {times.map(({ id, startsAt }) => <button key={id} type="button" aria-pressed={selectedSlot === id} onClick={() => setSlot(id)}>
        <Clock3 size={15} aria-hidden="true" /> {timeLabel.format(new Date(startsAt))}
      </button>)}
    </div>
    <div className="practical-confirm">
      <p>{selected ? slotTime(selected.startsAt) : 'Select a time to book your lesson.'}</p>
      <button className="button-primary" type="button" disabled={!selected || busy} onClick={() => { if (selected) onBook(selected.id); }}>
        Book lesson <ArrowRight size={17} aria-hidden="true" />
      </button>
    </div>
  </div>;
}

export function StudentTraining({ branch }: { branch: string }) {
  const [data, setData] = useState<Training>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    setData(await apiRequest<Training>('/student/training', undefined, signal));
  }, []);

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

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await work(); }
    catch (error) { setError(error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }

  const [view, setView] = useState<'upcoming' | 'completed'>('upcoming');
  const remaining = data?.plan.reduce((total, item) => total + item.remaining, 0);
  const completed = data?.bookings.filter((booking) => booking.completed) ?? [];
  const scheduled = data?.bookings.filter((booking) => !booking.completed).reverse() ?? [];
  const sessions = view === 'upcoming' ? scheduled : completed;

  return <div className="practical-page">
    <header className="practical-hero">
      <div className="practical-hero-copy">
        <span><MapPin size={16} aria-hidden="true" /> {branch}</span>
        <h1>My lessons</h1>
        <p>Book your next drive and see how you’re progressing.</p>
      </div>
      <div className="practical-hero-balance">
        <CarFront size={24} aria-hidden="true" />
        <strong>{remaining ?? '—'}</strong>
        <span>Lessons available</span>
      </div>
    </header>
    <div><DigitalId kind="student" label="Show digital student ID" className="button-primary" /></div>
    {error && <p className="staff-error" role="alert">{error}</p>}
    {notice && <p className="practical-notice" role="status"><Check size={18} aria-hidden="true" />{notice}</p>}
    {data ? <>
      <div className="practical-columns">
        <section className="practical-section">
          <h2><CalendarDays size={21} aria-hidden="true" /> Book a lesson</h2>
          {!data.plan.length && <p className="practical-empty">Contact your branch to confirm your purchased training package.</p>}
          {data.plan.map((item) => {
            const booked = item.lessons + item.paid - item.remaining;
            return <article className="practical-card" key={item.code}>
              <div className="practical-card-title">
                <span className="practical-icon"><CarFront size={23} aria-hidden="true" /></span>
                <div><h3>{item.label}</h3><p>Class {item.code} · {item.lessons} package lessons{item.paid > 0 && ` + ${item.paid} paid extras`}</p></div>
              </div>
              <div className="practical-usage"><span>{booked} booked</span><strong>{item.remaining} available</strong></div>
              <progress value={booked} max={item.lessons + item.paid} aria-label={`${item.label} lessons booked`} />
              {item.instructor && item.vehicle ?
                <div className="practical-assignment">
                  <span><UserRound size={16} aria-hidden="true" /> {item.instructor}</span>
                  <span><CarFront size={16} aria-hidden="true" /> {item.vehicle}</span>
                </div> : <p className="practical-empty">Your branch will assign an instructor and vehicle.</p>}
              {item.remaining === 0 ? <p className="practical-empty">Contact your branch to arrange and pay for extra lessons.</p> :
                item.instructor && item.vehicle && <SlotPicker slots={data.slots.filter(({ classCode }) => classCode === item.code)} busy={busy} onBook={(slot) => void run(async () => {
                  await apiRequest('/student/training/bookings', { body: { slot, classCode: item.code } });
                  setView('upcoming');
                  setNotice('Lesson booked. You’ll find it under My sessions.');
                  await refresh();
                })} />}
            </article>;
          })}
        </section>
        <section className="practical-section" aria-labelledby="practical-sessions">
          <h2 id="practical-sessions"><Clock3 size={21} aria-hidden="true" /> My sessions</h2>
          <div className="practical-switch" role="group" aria-label="Session history">
            <button type="button" aria-pressed={view === 'upcoming'} onClick={() => setView('upcoming')}>Booked <span>{scheduled.length}</span></button>
            <button type="button" aria-pressed={view === 'completed'} onClick={() => setView('completed')}>Completed <span>{completed.length}</span></button>
          </div>
          {!sessions.length && <div className="practical-empty practical-session-empty">
            <span className="practical-icon"><CalendarDays size={23} aria-hidden="true" /></span>
            <strong>{view === 'upcoming' ? 'No sessions booked' : 'No completed sessions'}</strong>
            <p>{view === 'upcoming' ? 'Your next booking will appear here.' : 'Your instructor’s feedback will appear here after a lesson.'}</p>
          </div>}
          {sessions.map((booking) => {
            const date = new Date(booking.startsAt);
            return <article key={booking.id} className="practical-card practical-session">
              <div className="practical-card-title">
                <span className="practical-date"><small>{weekday.format(date)}</small><strong>{dayLabel.format(date)}</strong></span>
                <div><h3>{timeLabel.format(date)} · Class {booking.classCode}</h3><p>{booking.instructor} · {booking.vehicle}</p></div>
              </div>
              <span className="practical-status" data-completed={Boolean(booking.completed)}>{booking.completed ? 'Completed' : booking.started ? 'In progress' : 'Booked'}</span>
              {booking.completed ? <details className="practical-feedback">
                <summary>Instructor feedback <strong>{booking.score}/100</strong><ChevronDown size={17} aria-hidden="true" /></summary>
                <ul>{booking.topics?.map((topic) => <li key={topic}>{topic}</li>)}</ul>
                {booking.comments && <p>{booking.comments}</p>}
              </details> : <p className="practical-muted"><QrCode size={16} aria-hidden="true" /> Show your student ID when your instructor is ready to scan.</p>}
            </article>;
          })}
        </section>
      </div>
    </> : !error && <p role="status">Loading training schedule…</p>}
  </div>;
}
