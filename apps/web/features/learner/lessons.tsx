'use client';

import { ArrowLeft, CalendarDays, ChevronRight, Clock3, MapPin, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { LessonSummary } from './widgets';
import { learner, lessons } from './demo';

export function Lessons() {
  const [upcoming, setUpcoming] = useState(true);
  const searchParams = useSearchParams();
  const lesson = lessons.find(({ id }) => id === searchParams.get('lesson'));

  if (lesson) {
    return (
      <div className="detail-layout">
        <Link href="/lessons" className="text-link"><ArrowLeft size={17} /> All lessons</Link>
        <div className="page-heading"><h1>{lesson.title}</h1><p>{lesson.focus}</p></div>
        <section className="card detail-card" aria-labelledby="lesson-detail-title">
          <div className="section-heading"><h2 id="lesson-detail-title">Lesson details</h2><span className="lesson-status">{lesson.status}</span></div>
          <dl className="detail-facts">
            <div><dt><CalendarDays size={18} /> Date</dt><dd>{lesson.date}</dd></div>
            <div><dt><Clock3 size={18} /> Time</dt><dd>{lesson.time} (Sri Lanka)</dd></div>
            <div><dt><MapPin size={18} /> Meeting point</dt><dd>{learner.branch}</dd></div>
            <div><dt><UserRound size={18} /> Instructor</dt><dd>{learner.instructor}</dd></div>
          </dl>
        </section>
      </div>
    );
  }

  return (
    <div className="detail-layout">
      <div className="page-heading"><h1>My lessons</h1><p>See where to meet and what you’ll practise.</p></div>
      <div className="segment-control" aria-label="Lesson filter">
        <button type="button" aria-pressed={upcoming} onClick={() => setUpcoming(true)}>Upcoming</button>
        <button type="button" aria-pressed={!upcoming} onClick={() => setUpcoming(false)}>Completed</button>
      </div>
      <div className="card lesson-list">
        {lessons.filter((item) => item.upcoming === upcoming).map((item) => (
          <Link key={item.id} className="lesson-row" href={`/lessons?lesson=${item.id}`}>
            <LessonSummary lesson={item} /><span className="lesson-status">{item.status}</span><ChevronRight className="row-chevron" size={18} />
          </Link>
        ))}
      </div>
    </div>
  );
}
