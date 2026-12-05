'use client';

import { useState } from 'react';
import { ArrowRight, ClipboardList, Wallet } from 'lucide-react';
import Link from 'next/link';
import { apiRequest } from '../../lib/api';
import { Journey } from '../learner/widgets';
import { StudentCard, type StudentCardData } from '../office/student-card';
import { DigitalId } from '../identity/digital-id';
import { DashboardGuide } from '../training/dashboard-guide';
import { StudentTraining } from '../training/student-training';
import type { ExamAttempt, StudentProfile } from './student-data';

export function ExamAttempts({ title, attempts, medium = 'en' }: {
  title: string; attempts: ExamAttempt[]; medium?: StudentProfile['learning']['medium'];
}) {
  const outcomes = {
    en: { Scheduled: 'Scheduled', Passed: 'Passed', Failed: 'Failed', Absent: 'Absent', Cancelled: 'Cancelled' },
    si: { Scheduled: 'නියමිතයි', Passed: 'සමත්', Failed: 'අසමත්', Absent: 'නොපැමිණි', Cancelled: 'අවලංගුයි' },
    ta: { Scheduled: 'திட்டமிடப்பட்டது', Passed: 'தேர்ச்சி', Failed: 'தோல்வி', Absent: 'வரவில்லை', Cancelled: 'இரத்தானது' },
  } as const;
  const empty = { en: 'No exam dates or results have been recorded.', si: 'විභාග දින හෝ ප්‍රතිඵල තවම සටහන් කර නැත.', ta: 'தேர்வுத் தேதிகள் அல்லது முடிவுகள் இன்னும் பதிவு செய்யப்படவில்லை.' };

  return (
    <section className="card detail-card">
      <h2>{title}</h2>
      {attempts.length ? (
        <ul className="document-list">
          {attempts.map(({ date, result }) => <li key={date}><time dateTime={date}>{date}</time><strong>{outcomes[medium][result]}</strong></li>)}
        </ul>
      ) : <p>{empty[medium]}</p>}
    </section>
  );
}

export function StudentLessons({ student }: { student: StudentProfile }) {
  return (
    <div className={student.learning.mode === 'passed' ? 'detail-layout practical-layout' : 'detail-layout'}>
      {student.learning.mode === 'passed' ? <>
        <StudentTraining branch={student.branch} />
        <DashboardGuide />
      </> :
        <>
          <div className="page-heading"><h1>My lessons</h1><p>View practical sessions and test dates for {student.branch}.</p></div>
          <section className="card detail-card"><h2>Practical lessons</h2><p>Booking opens after the school confirms your DMT written pass.</p>
            <Link className="text-link" href="/student/theory">Open theory learning <ArrowRight size={16} /></Link></section>
        </>}
      <ExamAttempts title="Practical test" attempts={student.exams.practical} />
      {student.exams.retestOn && <section className="card detail-card"><h2>Next retest</h2><time dateTime={student.exams.retestOn}>{student.exams.retestOn}</time></section>}
    </div>
  );
}

export function StudentProgress({ student }: { student: StudentProfile }) {
  return (
    <>
      <div className="page-heading"><h1>My progress</h1><p>See your registration and exam milestones.</p></div>
      <div className="records-grid">
        <section className="card detail-card"><h2>Road to your licence</h2><Journey student={student} /></section>
        <section className="card detail-card"><h2>Practical training</h2><p>View your lesson allowance, completed sessions and instructor feedback.</p><Link className="text-link" href={student.learning.mode === 'passed' ? '/student/lessons' : '/student/theory'}>
          {student.learning.mode === 'passed' ? 'View lessons' : 'Open theory learning'} <ArrowRight size={16} /></Link></section>
      </div>
    </>
  );
}

export function StudentAccount({ student }: { student: StudentProfile }) {
  const [card, setCard] = useState<StudentCardData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function viewCard() {
    setBusy(true);
    setError('');
    try {
      setCard(await apiRequest<StudentCardData>('/student/card'));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not open your student card.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading"><h1>My profile</h1><p>View your enrolment and student card.</p></div>
      <div className="records-grid">
        <section className="card detail-card">
          <h2>{student.name}</h2>
          <dl className="detail-facts">
            <div><dt>Registration</dt><dd>{student.reference}</dd></div>
            <div><dt>Branch</dt><dd>{student.branch}</dd></div>
            <div><dt>Vehicle classes</dt><dd>{student.vehicleClasses}</dd></div>
            <div><dt>Registered on</dt><dd>{student.registeredOn}</dd></div>
          </dl>
        </section>
        <section className="card detail-card">
          <h2 className="heading-with-icon"><ClipboardList size={22} /> Student card</h2>
          <p>{student.cardIssued ? 'Issued by your branch.' : 'Your branch has not issued your card yet.'}</p>
          {student.cardIssued && <button className="button-primary" type="button" disabled={busy} onClick={() => void viewCard()}>View student card</button>}
          {error && <p role="alert">{error}</p>}
        </section>
        <section className="card detail-card">
          <h2>Digital student ID</h2>
          <p>Use this ID for attendance scans at your branch.</p>
          <DigitalId kind="student" label="Show digital student ID" className="button-primary" />
        </section>
        <section className="card detail-card" id="payments">
          <h2 className="heading-with-icon"><Wallet size={22} /> Payments</h2>
          <p>Online payments are not available yet.</p>
        </section>
      </div>
      {card && <section className="card detail-card student-digital-card" aria-label="Issued student card"><StudentCard card={card} /></section>}
    </>
  );
}
