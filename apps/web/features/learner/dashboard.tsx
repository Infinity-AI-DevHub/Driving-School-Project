'use client';

import { ArrowRight, BookOpen, CalendarDays, CarFront, ChartNoAxesColumnIncreasing, ChevronRight, Wallet } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { slotTime, type Booking, type Plan } from '../training/training-data';
import type { StudentProfile } from '../student/student-data';
import { learner, lessons } from './demo';
import { Journey, LessonSummary } from './widgets';

const shortcuts = [
  { href: '/lessons', title: 'Lessons', detail: 'View schedule', icon: CalendarDays, color: 'purple' },
  { href: '/theory', title: 'Theory', detail: 'Review practice', icon: BookOpen, color: 'blue' },
  { href: '/progress', title: 'Progress', detail: 'Track training', icon: ChartNoAxesColumnIncreasing, color: 'green' },
  { href: '/profile#payments', title: 'Payments', detail: 'View balance', icon: Wallet, color: 'peach' },
];

export function Dashboard({ student }: { student?: StudentProfile } = {}) {
  const prefix = student ? '/student' : '';
  const hasPassed = student?.learning.mode === 'passed';
  const [training, setTraining] = useState<{ plan: Plan[]; bookings: Booking[]; asOf: string }>();
  const [trainingUnavailable, setTrainingUnavailable] = useState(false);
  useEffect(() => {
    if (!hasPassed) return;
    const controller = new AbortController();
    void apiRequest<{ plan: Plan[]; bookings: Booking[] }>('/student/training', undefined, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setTraining({ ...result, asOf: new Date().toISOString() }); })
      .catch(() => { if (!controller.signal.aborted) setTrainingUnavailable(true); });
    return () => controller.abort();
  }, [hasPassed]);
  const nextBooking = training?.bookings.filter(({ completed, started, canScan, startsAt }) =>
    !completed && (started || canScan || startsAt > training.asOf)).at(-1);
  const completedCount = training?.bookings.filter(({ completed }) => completed).length ?? 0;
  const remaining = training?.plan.reduce((sum, item) => sum + item.remaining, 0) ?? 0;
  const allowance = training?.plan.reduce((sum, item) => sum + item.lessons + item.paid, 0) ?? 0;
  const firstName = student ? student.name.trim().split(/\s+/)[0] : learner.firstName;
  const progress = Math.round(learner.completedLessons / learner.lessonAllowance * 100);

  return (
    <>
      <div className="page-heading">
        <h1>Hi, {firstName}! <span className="wave" aria-hidden="true">✦</span></h1>
        <p>Here’s what’s next on your way to a driving licence.</p>
        {!student && <Link className="text-link" href="/login">Sign in <ArrowRight size={16} /></Link>}
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-column">
          <section className="hero" aria-labelledby="next-lesson">
            <div className="hero-orbit" aria-hidden="true" />
            <Image className="hero-car" src="/learner-car.webp" alt="" width={900} height={467} sizes="(max-width: 700px) 220px, 410px" preload />
            <div className="hero-content">
              {student ? <>
                <span className="hero-label"><CarFront size={15} /> Learner account</span>
                <h2 id="next-lesson">{hasPassed ? 'Practical training' : 'Your written exam'}</h2>
                <p>{student.branch} · {student.reference}</p>
                <Link href={hasPassed ? '/student/lessons' : '/student/theory'} className="button-primary">
                  {hasPassed ? 'Practical lessons' : 'Open theory learning'} <ArrowRight size={17} />
                </Link>
              </> : <>
              <span className="hero-label"><CarFront size={15} /> Next lesson</span>
              <h2 id="next-lesson">{lessons[0].title}</h2>
              <p><CalendarDays size={16} /> {lessons[0].date}<br className="mobile-break" /><span className="hero-time"><span aria-hidden="true">·</span> {lessons[0].time}</span></p>
              <Link href={`/lessons?lesson=${lessons[0].id}`} className="button-primary">Lesson details <ArrowRight size={17} /></Link>
              </>}
            </div>
          </section>

          <section className="dashboard-section" aria-labelledby="quick-heading">
            <h2 id="quick-heading">Quick access</h2>
            <div className="shortcut-grid">
              {shortcuts.filter(({ href }) => !student || (hasPassed ? href !== '/theory' : href !== '/lessons')).map(({ href, title, detail, icon: Icon, color }) => (
                <Link key={href} href={prefix + href} className="shortcut card">
                  <span className={`tile-icon ${color}`}><Icon size={22} /></span>
                  <strong>{title}</strong><small>{detail}</small>
                </Link>
              ))}
            </div>
          </section>

          {(!student || hasPassed) && <section className="dashboard-section" aria-labelledby="upcoming-heading">
            <div className="section-heading"><h2 id="upcoming-heading">Upcoming lessons</h2><Link href={prefix + "/lessons"} className="text-link">View schedule <ArrowRight size={16} /></Link></div>
            <div className="card lesson-list">
              {student ? nextBooking ? <Link href="/student/lessons" className="lesson-row">
                <span className="tile-icon purple"><CalendarDays size={21} aria-hidden="true" /></span>
                <div><strong>{slotTime(nextBooking.startsAt)}</strong><p>{nextBooking.instructor} · Class {nextBooking.classCode}</p></div>
                <ChevronRight className="row-chevron" size={18} aria-hidden="true" />
              </Link> : <p className="student-empty">{trainingUnavailable ? 'Schedule temporarily unavailable.' : training ? 'No upcoming lessons booked.' : 'Loading your schedule…'}</p> : lessons.filter((lesson) => lesson.upcoming).map((lesson) => (
                <Link key={lesson.id} className="lesson-row" href={`/lessons?lesson=${lesson.id}`}>
                  <LessonSummary lesson={lesson} /><span className="lesson-status">{lesson.status}</span><ChevronRight className="row-chevron" size={18} />
                </Link>
              ))}
            </div>
          </section>}
        </div>
        <div className="dashboard-column dashboard-side">
          <section className="card progress-card" aria-labelledby="training-heading">
            <div className="section-heading"><h2 id="training-heading">Training progress</h2><span className="tile-icon purple"><ChartNoAxesColumnIncreasing size={19} /></span></div>
            {student ? hasPassed && training ? <>
              <div className="training-count"><strong>{completedCount}</strong><span> / {allowance} lessons completed</span></div>
              {allowance > 0 && <progress value={completedCount} max={allowance} aria-label="Completed lessons" />}
              <div className="training-meta"><span>{remaining} available to book</span></div>
            </> : <p className="student-empty">{hasPassed ? trainingUnavailable ? 'Training progress temporarily unavailable.' : 'Loading training progress…' :
              'Practical training opens after the school confirms your written exam pass.'}</p> : <>
            <div className="training-count"><strong>{learner.completedLessons}</strong><span> / {learner.lessonAllowance} lessons</span></div>
            <progress value={learner.completedLessons} max={learner.lessonAllowance} aria-label="Completed lessons" />
            <div className="training-meta"><span>{learner.lessonAllowance - learner.completedLessons} lessons remaining</span><strong>{progress}% complete</strong></div>
            </>}
            <Link className="text-link progress-link" href={prefix + "/progress"}>See my progress <ArrowRight size={16} /></Link>
          </section>
          <section className="card journey-card" aria-labelledby="journey-heading">
            <h2 id="journey-heading">Road to your licence</h2>
            <Journey student={student} />
          </section>
        </div>
      </div>
    </>
  );
}
