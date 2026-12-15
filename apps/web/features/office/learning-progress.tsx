
import { LocalText } from '../localization/locale';
export type ProgressReport = {
  medium: 'en' | 'si' | 'ta';
  mode: 'study' | 'awaiting_retest' | 'passed';
  lectureTitles: { id: number; title: string }[];
  reading: { id: number; activeSeconds: number; readAt: string | null }[];
  attempts: { id: string; paperNumber: number; startedAt: string; submittedAt: string | null; expiresAt: string; score: number | null }[];
  requests: { date: string }[];
};

export function LearningProgress({ name, report, onClose }: { name: string; report: ProgressReport; onClose: () => void }) {
  const mode = { study: 'Theory open', awaiting_retest: 'Awaiting next written date', passed: 'DMT written pass confirmed' };
  const medium = { si: 'Sinhala', en: 'English', ta: 'Tamil' };
  return (
    <div className="office-form">
      <div className="section-heading">
        <h2><LocalText text={"Learning progress ·"} /> {name}</h2>
        <button className="dmt-secondary" type="button" onClick={onClose}><LocalText text={"Back to registrations"} /></button>
      </div>
      <section className="card office-section">
        <h2>{mode[report.mode]}</h2>
        <p>{medium[report.medium]} <LocalText text={"medium ·"} /> {report.reading.filter(({ readAt }) => readAt).length} <LocalText text={"of"} /> {report.lectureTitles.length} <LocalText text={"lessons marked read"} /></p>
        <ul className="staff-list">{report.lectureTitles.map(({ id, title }) => {
          const entry = report.reading.find((item) => item.id === id);
          const seconds = entry?.activeSeconds ?? 0;
          return <li key={id}><strong>{title}</strong><span>{entry?.readAt ? 'Read' : 'Unread'} · {Math.floor(seconds / 60)} <LocalText text={"min"} /> {seconds % 60} <LocalText text={"sec active"} /></span></li>;
        })}</ul>
      </section>
      <section className="card office-section">
        <h2><LocalText text={"Mock exam attempts"} /></h2>
        {report.attempts.length ? <ul className="staff-list">{report.attempts.map((item) => (
          <li key={item.id}><strong><LocalText text={"Paper"} /> {item.paperNumber}</strong>
            <span>{new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.startedAt))}</span>
            <span>{item.score === null ? 'In progress' : `${item.score} / 40`}</span>
          </li>
        ))}</ul> : <p><LocalText text={"No attempts yet."} /></p>}
      </section>
      <section className="card office-section">
        <h2><LocalText text={"Practical lesson requests"} /></h2>
        {report.requests.length ? <ul className="staff-list">{report.requests.map(({ date }) => <li key={date}>{date}</li>)}</ul> : <p><LocalText text={"No requests yet."} /></p>}
      </section>
    </div>
  );
}
