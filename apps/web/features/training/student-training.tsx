'use client';

import { LocalText, useLocale, type Language } from '../localization/locale';

import { ArrowRight, CalendarDays, CarFront, Check, ChevronDown, Clock3, MapPin, UserRound } from 'lucide-react';
import { DrivingHistory } from './driving-periods';
import { DigitalId } from '../identity/digital-id';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { slotTime, type Booking, type Plan } from './training-data';
import './student-training.css';

type Slot = { id: string; classCode: string; startsAt: string; seats: number };
import type { TopicGroup } from "./training-data";

type Training = { instructors?:{id:string;name:string;classCode:string;label:string}[]; plan: Plan[]; slots: Slot[]; bookings: Booking[]; topicsByClass: Record<string,string[]>; topicGroupsByClass?:Record<string,TopicGroup[]> };
const zone = { timeZone: 'Asia/Colombo' };
const dayKey = new Intl.DateTimeFormat('en-CA', { ...zone, year: 'numeric', month: '2-digit', day: '2-digit' });
const calendarFormats = Object.fromEntries((['en', 'si', 'ta'] as const).map((language) => [language, {
  weekday: new Intl.DateTimeFormat(`${language}-LK`, { ...zone, weekday: 'short' }),
  dayLabel: new Intl.DateTimeFormat(`${language}-LK`, { ...zone, day: 'numeric', month: 'short' }),
  timeLabel: new Intl.DateTimeFormat(`${language}-LK`, { ...zone, hour: 'numeric', minute: '2-digit' }),
}])) as Record<Language, { weekday: Intl.DateTimeFormat; dayLabel: Intl.DateTimeFormat; timeLabel: Intl.DateTimeFormat }>;

function SlotPicker({ slots, busy, onBook, moving = false }: { slots: Slot[]; busy: boolean; onBook: (slot: string) => void; moving?: boolean }) {
  const { t: translateInterface, language } = useLocale();
  const { weekday, dayLabel, timeLabel } = calendarFormats[language];
  const [selectedDay, setDay] = useState('');
  const [selectedSlot, setSlot] = useState('');
  const days = [...new Map(slots.map(({ startsAt }) => [dayKey.format(new Date(startsAt)), startsAt])).entries()];
  const day = days.some(([key]) => key === selectedDay) ? selectedDay : days[0]?.[0];
  const times = slots.filter(({ startsAt }) => dayKey.format(new Date(startsAt)) === day);
  const selected = times.find(({ id }) => id === selectedSlot);

  if (!slots.length) return <p className="practical-empty"><LocalText text={"No times are available right now. Check back when your instructor publishes more."} /></p>;
  return <div className="practical-picker">
    <strong><LocalText text={"Choose a date"} /></strong>
    <div className="practical-days" role="group" aria-label={translateInterface("Available dates · Sri Lanka")}>
      {days.map(([key, startsAt]) => <button key={key} type="button" aria-pressed={day === key} onClick={() => { setDay(key); setSlot(''); }}>
        <small>{weekday.format(new Date(startsAt))}</small><strong>{dayLabel.format(new Date(startsAt))}</strong>
      </button>)}
    </div>
    <strong><LocalText text={"Choose a time"} /> <small className="practical-muted"><LocalText text={"· Sri Lanka"} /></small></strong>
    <div className="practical-times" role="group" aria-label={translateInterface("Available times · Sri Lanka")}>
      {times.map(({ id, startsAt, seats }) => <button key={id} type="button" aria-pressed={selectedSlot === id} onClick={() => setSlot(id)}>
        <Clock3 size={15} aria-hidden="true" /> {timeLabel.format(new Date(startsAt))}<small>{seats} {translateInterface(seats === 1 ? 'place' : 'places')}</small>
      </button>)}
    </div>
    <div className="practical-confirm">
      <p>{selected ? slotTime(selected.startsAt) : translateInterface(moving ? 'Select a new time for this lesson.' : 'Select a time to book your lesson.')}</p>
      <button className="button-primary" type="button" disabled={!selected || busy} onClick={() => { if (selected) onBook(selected.id); }}>
        {translateInterface(moving ? 'Confirm new time' : 'Book lesson')} <ArrowRight size={17} aria-hidden="true" />
      </button>
    </div>
  </div>;
}

export function StudentTraining({ branch }: { branch: string }) {
  const { t: translateInterface, language } = useLocale();
  const { weekday, dayLabel, timeLabel } = calendarFormats[language];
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

  const bookings = data?.bookings;
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!bookings || !id.startsWith('booking-')) return;
    document.getElementById(id)?.scrollIntoView({ block:'start' });
  }, [bookings]);

  const [view, setView] = useState<'upcoming' | 'completed' | 'cancelled'>('upcoming');
  const [moving, setMoving] = useState('');
  const remaining = data?.plan.reduce((total, item) => total + item.remaining, 0);
  const completed = data?.bookings.filter((booking) => booking.completed) ?? [];
  const scheduled = data?.bookings.filter((booking) => !booking.completed && !booking.cancelled).reverse() ?? [];
  const cancelled = data?.bookings.filter((booking) => booking.cancelled) ?? [];
  const sessions = view === 'upcoming' ? scheduled : view === 'completed' ? completed : cancelled;

  return <div className="practical-page">
    <header className="practical-hero">
      <div className="practical-hero-copy">
        <span><MapPin size={16} aria-hidden="true" /> {branch}</span>
        <h1><LocalText text={"My lessons"} /></h1>
        <p><LocalText text={"Book your next drive and see how you’re progressing."} /></p>
      </div>
      <div className="practical-hero-balance">
        <CarFront size={24} aria-hidden="true" />
        <strong>{remaining ?? '—'}</strong>
        <span><LocalText text={"Lessons available"} /></span>
      </div>
    </header>
    <div><DigitalId kind="student" label="Show digital student ID" className="button-primary" /></div>
    {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
    {notice && <p className="practical-notice" role="status"><Check size={18} aria-hidden="true" />{translateInterface(notice)}</p>}
    {data ? <>
      <div className="practical-columns">
        <section className="practical-section">
          <h2><CalendarDays size={21} aria-hidden="true" /> <LocalText text={"Book a lesson"} /></h2>
          {!data.plan.length && <p className="practical-empty"><LocalText text={"Contact your branch to confirm your purchased training package."} /></p>}
          {data.plan.map((item) => {
            const instructors = data.instructors?.filter(instructor=>instructor.classCode===item.code) ?? [];
            const booked = item.lessons + item.paid - item.remaining;
            return <article className="practical-card" key={item.code}>
              <div className="practical-card-title">
                <span className="practical-icon"><CarFront size={23} aria-hidden="true" /></span>
                <div><h3><LocalText text={item.label} /></h3><p><LocalText text={"Class"} /> {item.code} · {item.lessons} <LocalText text={"package lessons"} />{item.paid > 0 && ` + ${item.paid} paid extras`}</p></div>
              </div>
              <details className="practical-curriculum">
                <summary><LocalText text="Branch instructors" /></summary>
                {instructors.length ? <ul>{instructors.map(instructor=><li key={instructor.id}>
                  {instructor.name} · {instructor.classCode}: <LocalText text={instructor.label} />
                </li>)}</ul> : <p><LocalText text="No instructors are listed for this class at your branch." /></p>}
              </details>
              <details className="practical-curriculum">
                <summary><LocalText text={"Lessons for class"} /> {item.code}</summary>
                <ol>{data.topicGroupsByClass?.[item.code] ? data.topicGroupsByClass[item.code].map(group=><li key={group.id}><strong><LocalText text={group.title}/></strong>{group.children.length>0&&<ul>{group.children.map(child=><li key={child.id}><LocalText text={child.title}/></li>)}</ul>}</li>) : (data.topicsByClass[item.code] ?? []).map(topic=><li key={topic}><LocalText text={topic}/></li>)}</ol>
              </details>
              <div className="practical-usage"><span>{booked} <LocalText text={"booked"} /></span><strong>{item.remaining} <LocalText text={"available"} /></strong></div>
              <progress value={booked} max={item.lessons + item.paid} aria-label={`${item.label} lessons booked`} />
              {item.instructor && item.vehicle ?
                <div className="practical-assignment">
                  <span><UserRound size={16} aria-hidden="true" /> {item.instructor} · {item.code}: <LocalText text={item.label} /></span>
                  <span><CarFront size={16} aria-hidden="true" /> {item.vehicle}</span>
                </div> : <p className="practical-empty"><LocalText text={"Your branch will assign an instructor and vehicle."} /></p>}
              {item.remaining === 0 ? <p className="practical-empty"><LocalText text={"Contact your branch to arrange and pay for extra lessons."} /></p> :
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
          <h2 id="practical-sessions"><Clock3 size={21} aria-hidden="true" /> <LocalText text={"My sessions"} /></h2>
          <div className="practical-switch" role="group" aria-label={translateInterface("Session history")}>
            <button type="button" aria-pressed={view === 'upcoming'} onClick={() => setView('upcoming')}><LocalText text={"Booked"} /> <span>{scheduled.length}</span></button>
            <button type="button" aria-pressed={view === 'completed'} onClick={() => setView('completed')}><LocalText text={"Completed"} /> <span>{completed.length}</span></button>
            <button type="button" aria-pressed={view === 'cancelled'} onClick={() => setView('cancelled')}><LocalText text={"Cancelled"} /> <span>{cancelled.length}</span></button>
          </div>
          {!sessions.length && <div className="practical-empty practical-session-empty">
            <span className="practical-icon"><CalendarDays size={23} aria-hidden="true" /></span>
            <strong>{translateInterface(view === 'upcoming' ? 'No sessions booked' : view === 'completed' ? 'No completed sessions' : 'No cancelled sessions')}</strong>
            <p>{translateInterface(view === 'upcoming' ? 'Your next booking will appear here.' : view === 'completed' ? 'Your instructor’s feedback will appear here after a lesson.' : 'Any slots your instructor cancels will appear here.')}</p>
          </div>}
          {sessions.map((booking) => {
            const date = new Date(booking.startsAt);
            return <article key={booking.id} id={`booking-${booking.id}`} className="practical-card practical-session">
              <div className="practical-card-title">
                <span className="practical-date"><small>{weekday.format(date)}</small><strong>{dayLabel.format(date)}</strong></span>
                <div><h3>{timeLabel.format(date)} <LocalText text={"· Class"} /> {booking.classCode}</h3><p>{booking.instructor} · {booking.vehicle}</p>{booking.plannedTopic && <p><LocalText text="Planned lesson topic" /> · {booking.plannedTopic}</p>}</div>
              </div>
              <span className="practical-status" data-completed={Boolean(booking.completed)}>{translateInterface(booking.cancelled ? 'Cancelled' : booking.completed ? 'Completed' : booking.started ? 'In progress' : booking.moved ? 'Rescheduled' : 'Booked')}</span>
              {booking.completed ? <details className="practical-feedback">
                <summary><LocalText text={"Instructor feedback"} /> <strong>{booking.score===null?<LocalText text="Not recorded"/>:`${booking.score}/100`}</strong><ChevronDown size={17} aria-hidden="true" /></summary>
                <ul>{booking.topics?.map((topic) => <li key={topic}><LocalText text={topic} /></li>)}</ul>
                {booking.comments && <p>{booking.comments}</p>}
              </details> : booking.cancelled ? <p className="practical-muted"><LocalText text={"The lesson credit is available to book again."} /></p> :
                <p className="practical-muted"><UserRound size={16} aria-hidden="true" /> <LocalText text={"Your instructor will record your attendance and each driving turn."} /></p>}
              {Boolean(booking.completed) && <DrivingHistory booking={booking} student />}
              {Boolean(booking.canMove) && <>
                <button type="button" className="button-primary" aria-expanded={moving === booking.id}
                  onClick={() => setMoving(moving === booking.id ? '' : booking.id)}><LocalText text={"Reschedule lesson"} /></button>
                {moving === booking.id && <SlotPicker moving slots={data.slots.filter(({ classCode, id }) => classCode === booking.classCode && id !== booking.slotId)}
                  busy={busy} onBook={(slot) => void run(async () => {
                    await apiRequest(`/student/training/bookings/${booking.id}/reschedule`, { body: { slot } });
                    await refresh();
                    setMoving('');
                    setNotice('Lesson moved to your selected time.');
                  })} />}
              </>}
            </article>;
          })}
        </section>
      </div>
    </> : !error && <p role="status"><LocalText text={"Loading training schedule…"} /></p>}
  </div>;
}
