
import { LocalText } from '../localization/locale';
import { CheckCircle2, ClipboardList, Wallet } from 'lucide-react';
import { Journey } from './widgets';
import { learner, skills } from './demo';

const documents = [
  { title: 'Signed application', status: 'On file' },
  { title: 'Student card', status: 'Issued' },
  { title: 'NTMI medical report', status: 'Verified' },
  { title: 'Learner’s permit', status: 'On file' },
];

export function Progress() {
  return (
    <>
      <div className="page-heading"><h1><LocalText text={"My progress"} /></h1><p><LocalText text={"Review training milestones and the skills you’re building."} /></p></div>
      <div className="records-grid">
        <section className="card detail-card">
          <h2><LocalText text={"Practical training"} /></h2>
          <p>{learner.completedLessons} <LocalText text={"of"} /> {learner.lessonAllowance} <LocalText text={"lessons completed"} /></p>
          <progress aria-label="Completed lessons" value={learner.completedLessons} max={learner.lessonAllowance} />
          <h3><LocalText text={"Instructor assessment"} /></h3>
          <ul className="skills">
            {skills.map(({ title, value }) => <li key={title}><div><strong>{title}</strong><span>{value}%</span></div><progress aria-label={title} value={value} max={100} /></li>)}
          </ul>
        </section>
        <section className="card detail-card"><h2><LocalText text={"Road to your licence"} /></h2><Journey /></section>
      </div>
    </>
  );
}

export function Profile() {
  return (
    <>
      <div className="page-heading"><h1><LocalText text={"My profile"} /></h1><p><LocalText text={"View your enrolment, documents and training balance."} /></p></div>
      <div className="records-grid">
        <section className="card detail-card">
          <div className="profile-heading"><span className="avatar">{learner.initials}</span><div><h2>{learner.name}</h2><p>{learner.reference}</p></div></div>
          <dl className="detail-facts">
            <div><dt><LocalText text={"Branch"} /></dt><dd>{learner.branch}</dd></div>
            <div><dt><LocalText text={"Assigned instructor"} /></dt><dd>{learner.instructor}</dd></div>
            <div><dt><LocalText text={"Vehicle class"} /></dt><dd><LocalText text={"Light motor vehicle"} /></dd></div>
          </dl>
        </section>
        <section className="card detail-card">
          <h2 className="heading-with-icon"><ClipboardList size={22} /> <LocalText text={"Documents"} /></h2>
          <ul className="document-list">
            {documents.map(({ title, status }) => <li key={title}><span>{title}</span><span><CheckCircle2 size={15} />{status}</span></li>)}
          </ul>
        </section>
        <section className="card detail-card" id="payments">
          <h2 className="heading-with-icon"><Wallet size={22} /><LocalText text={"Payments"} /></h2>
          <p><LocalText text={"Online payments are not available yet."} /></p>
          <dl className="detail-facts">
            <div><dt><LocalText text={"Training package"} /></dt><dd>LKR 28,000</dd></div>
            <div><dt><LocalText text={"Paid to date"} /></dt><dd>LKR 20,000</dd></div>
            <div><dt><LocalText text={"Remaining balance"} /></dt><dd>LKR 8,000</dd></div>
          </dl>
        </section>
      </div>
    </>
  );
}
