import { LocalText } from '../localization/locale';
import { CarFront, Check, Clock3, MapPin } from 'lucide-react';
import type { StudentProfile } from '../student/student-data';
import { learner, lessons, stages } from './demo';

export function LessonSummary({ lesson }: { lesson: typeof lessons[number] }) {
  return (
    <>
      <time className="date-tile"><small>{lesson.month}</small><strong>{lesson.day}</strong></time>
      <div className="lesson-info">
        <strong><LocalText text={lesson.title} /></strong>
        <span><Clock3 size={14} />{lesson.time}<span className="lesson-separator">·</span><MapPin size={14} />{learner.branch}</span>
      </div>
    </>
  );
}

export function Journey({ student }: { student?: StudentProfile } = {}) {
  const writtenPassed = student?.learning.mode === 'passed';
  const practicalPassed = student?.exams.practical.toSorted((a,b) => a.date.localeCompare(b.date)).at(-1)?.result === 'Passed';
  const licenceIssued = Boolean(student?.licenceIssuedOn);
  const milestones = student ? stages.map((stage, index) => ({
    ...stage,
    status: index === 0 || (index === 1 && writtenPassed) || ((index === 2 || index === 3) && practicalPassed) || (index === 4 && licenceIssued) ? 'Complete' :
      (index === 1 && !writtenPassed) || (writtenPassed && index === 2 && !practicalPassed) || (index === 4 && practicalPassed) ? 'In progress' : 'Upcoming',
  })) : stages;
  return <ol className="journey">
    {milestones.map(({ title, status, description }) => (
      <li key={title} data-status={status}>
        <span className="stage-icon">{status === 'Complete' ? <Check size={13} /> : status === 'In progress' ? <CarFront size={15} /> : <span />}</span>
        <div><strong><LocalText text={title} /></strong><small><LocalText text={description} /></small></div>
        <span className="stage-state"><LocalText text={status} /></span>
      </li>
    ))}
  </ol>;
}
