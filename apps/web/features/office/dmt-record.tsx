'use client';

import { LocalText, useLocale } from '../localization/locale';

import { useRef, useState } from 'react';

const outcomes = ['Scheduled', 'Passed', 'Failed', 'Absent', 'Cancelled'] as const;
type Outcome = typeof outcomes[number];
type Attempt = { date: string; result: Outcome };
type AttemptField = Attempt & { key: number };

export type DmtDetails = {
  reference: string | null;
  permitReceivedOn: string | null;
  retestOn: string | null;
  written: Attempt[];
  practical: Attempt[];
};

export type DmtRecord = { revision: number; details: DmtDetails; recordedAt: string | null; smsEnabled: boolean };

function AttemptFields({ legend, attempts, onChange }: {
  legend: string;
  attempts: AttemptField[];
  onChange: (attempts: AttemptField[]) => void;
}) {
  const nextKey = useRef(attempts.length);
  return (
    <fieldset className="staff-branches dmt-attempts">
      <legend>{legend}</legend>
      {attempts.length === 0 && <p><LocalText text={"No attempts recorded."} /></p>}
      {attempts.map((attempt, index) => (
        <div className="dmt-attempt" key={attempt.key}>
          <label className="office-field"><span>{legend} <LocalText text={"date"} /> {index + 1}</span>
            <input type="date" required value={attempt.date} onChange={(event) => {
              onChange(attempts.map((item) => item.key === attempt.key ? { ...item, date: event.target.value } : item));
            }} />
          </label>
          <label className="office-field"><span>{legend} <LocalText text={"result"} /> {index + 1}</span>
            <select value={attempt.result} onChange={(event) => {
              onChange(attempts.map((item) => item.key === attempt.key ? { ...item, result: event.target.value as Outcome } : item));
            }}>
              {outcomes.map((outcome) => <option key={outcome}>{outcome}</option>)}
            </select>
          </label>
          <button type="button" className="dmt-secondary" aria-label={`Remove ${legend.toLowerCase()} attempt ${index + 1}`}
            onClick={() => onChange(attempts.filter(({ key }) => key !== attempt.key))}><LocalText text={"Remove"} /></button>
        </div>
      ))}
      <button type="button" className="dmt-secondary" disabled={attempts.length >= 30} onClick={() => {
        onChange([...attempts, { key: nextKey.current++, date: '', result: 'Scheduled' }]);
      }}><LocalText text={"Add"} /> {legend.toLowerCase()} <LocalText text={"attempt"} /></button>
    </fieldset>
  );
}

export type ExamNotice = { examType: 'written' | 'practical' | 'retest'; date: string };

export function DmtEditor({ record, learnerName, busy, onSave, onClose, onSendSms }: {
  record: DmtRecord;
  learnerName: string;
  busy: boolean;
  onSave: (record: Pick<DmtRecord, 'revision' | 'details'>) => void;
  onSendSms: (notice: ExamNotice) => void;
  onClose: () => void;
}) {
  const { t: translateInterface } = useLocale();
  const [written, setWritten] = useState(() => record.details.written.map((item, key) => ({ ...item, key })));
  const [practical, setPractical] = useState(() => record.details.practical.map((item, key) => ({ ...item, key })));

  const [selectedNotice, setSelectedNotice] = useState('');
  const today = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Colombo' }).format(new Date());
  const scheduled: ExamNotice[] = [];
  for (const examType of ['written', 'practical'] as const) {
    for (const { date, result } of record.details[examType]) {
      if (result === 'Scheduled' && date >= today) scheduled.push({ examType, date });
    }
  }
  if (record.details.retestOn && record.details.retestOn >= today) {
    scheduled.push({ examType: 'retest', date: record.details.retestOn });
  }
  const noticeLabels = { written: 'Written test', practical: 'Practical test', retest: 'Retest' };

  return (
    <form className="card office-section office-form" method="post" onSubmit={(event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const text = (key: string) => String(values.get(key) ?? '').trim() || null;
      const exams = (items: AttemptField[]) => items.map(({ date, result }) => ({ date, result }));
      onSave({
        revision: record.revision,
        details: {
          reference: text('reference'),
          permitReceivedOn: text('permitReceivedOn'),
          retestOn: text('retestOn'),
          written: exams(written),
          practical: exams(practical),
        },
      });
    }}>
      <h2><LocalText text={"DMT record ·"} /> {learnerName}</h2>
      <fieldset className="dmt-edit-fields" disabled={busy}>
        <div className="office-fields">
          <label className="office-field"><span><LocalText text={"SM/MT reference"} /></span>
            <input name="reference" maxLength={64} defaultValue={record.details.reference ?? ''} />
          </label>
          <label className="office-field"><span><LocalText text={"L permit received on"} /></span>
            <input type="date" name="permitReceivedOn" defaultValue={record.details.permitReceivedOn ?? ''} />
          </label>
          <label className="office-field"><span><LocalText text={"Next retest date"} /></span>
            <input type="date" name="retestOn" defaultValue={record.details.retestOn ?? ''} />
          </label>
        </div>
        <AttemptFields legend="Written test" attempts={written} onChange={setWritten} />
        <AttemptFields legend="Practical test" attempts={practical} onChange={setPractical} />
      </fieldset>
      <fieldset className="staff-branches dmt-attempts" disabled={busy}>
        <legend><LocalText text={"Exam SMS"} /></legend>
        {!record.smsEnabled ? <p><LocalText text={"SMS sending is disabled."} /></p> : scheduled.length ? (
          <>
            <label className="office-field"><span><LocalText text={"Saved exam to notify"} /></span>
              <select value={selectedNotice} onChange={(event) => setSelectedNotice(event.target.value)}>
                <option value=""><LocalText text={"Select an exam"} /></option>
                {scheduled.map(({ examType, date }, index) => <option key={`${examType}-${date}`} value={index}>{noticeLabels[examType]} · {date}</option>)}
              </select>
            </label>
            <p><LocalText text={"This sends the saved exam date to the learner’s registered mobile number."} /></p>
            <button type="button" className="dmt-secondary" disabled={selectedNotice === ''} onClick={() => {
              const notice = scheduled[Number(selectedNotice)];
              if (notice && window.confirm(`Send the ${noticeLabels[notice.examType].toLowerCase()} date (${notice.date}) by SMS?`)) {
                onSendSms(notice);
              }
            }}><LocalText text={"Send exam SMS"} /></button>
          </>
        ) : <p><LocalText text={"Save a scheduled exam or retest to send an SMS."} /></p>}
      </fieldset>
      <div className="office-actions">
        <button type="button" className="dmt-secondary" disabled={busy} onClick={onClose}><LocalText text={"Back to registrations"} /></button>
        <button type="submit" className="button-primary" disabled={busy}>{translateInterface(busy ? 'Saving…' : 'Save DMT record')}</button>
      </div>
    </form>
  );
}
