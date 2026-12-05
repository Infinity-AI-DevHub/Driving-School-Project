'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../../lib/api';

type LessonRequest = { date: string };

export function LessonRequests() {
  const [requests, setRequests] = useState<LessonRequest[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const today = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Colombo' }).format(new Date());

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<LessonRequest[]>('/student/lesson-requests', undefined, controller.signal).then(setRequests).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, []);

  return (
    <section className="card detail-card">
      <h2>Request a practical lesson</h2>
      <p>Choose a preferred date. Your branch confirms availability.</p>
      {error && <p className="learning-error" role="alert">{error}</p>}
      <form method="post" className="lesson-request-form" onSubmit={(event) => {
        event.preventDefault();
        const date = new FormData(event.currentTarget).get('date');
        setError('');
        setBusy(true);
        apiRequest<LessonRequest>('/student/lesson-requests', { body: { date } })
          .then((item) => setRequests((current) => [item, ...current.filter(({ date }) => date !== item.date)]))
          .catch((error: Error) => setError(error.message))
          .finally(() => setBusy(false));
      }}>
        <label className="office-field"><span>Preferred date</span><input type="date" name="date" min={today} required /></label>
        <button className="button-primary" type="submit" disabled={busy}>Request lesson</button>
      </form>
      {!!requests.length && <ul className="document-list">{requests.map(({ date }) => <li key={date}><time dateTime={date}>{date}</time><strong>Requested</strong></li>)}</ul>}
    </section>
  );
}
