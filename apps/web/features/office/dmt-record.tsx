'use client';

import { LocalText, useLocale } from '../localization/locale';

import { useRef, useState } from 'react';
import { DmtUpdateOptions,type DmtSubmissionOptions } from './dmt-updates';

const outcomes = ['Scheduled', 'Passed', 'Failed', 'Absent', 'Cancelled'] as const;
type Outcome = typeof outcomes[number];
type Attempt = { date: string; result: Outcome; marks?: number; reason?: string };
type AttemptField = Attempt & { key: number };

export type DmtDetails = {
  reference: string | null;
  dsrNumber?: string | null;
  permitNumber?: string | null;
  mtNumber?: string | null;
  certificateNumber?: string | null;
  busCertificateNumber?:string|null;
  primeMoverCertificateNumber?:string|null;
  dsrReceivedOn?:string|null;
  mtReceivedOn?:string|null;
  certificateReceivedOn?:string|null;
  busCertificateReceivedOn?:string|null;
  primeMoverCertificateReceivedOn?:string|null;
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
              onChange(attempts.map((item) => item.key === attempt.key ? { ...item, result: event.target.value as Outcome, marks: ['Passed','Failed'].includes(event.target.value) ? item.marks : undefined, reason: ['Failed','Absent','Cancelled'].includes(event.target.value) ? item.reason : undefined } : item));
            }}>
              {outcomes.map((outcome) => <option key={outcome}>{outcome}</option>)}
            </select>
          </label>
          {['Passed','Failed'].includes(attempt.result) && <label className="office-field"><span><LocalText text="Marks (optional)" /></span>
            <input type="number" min={0} max={100} step="any" value={attempt.marks ?? ''} onChange={(event) => {
              const marks = event.target.value === '' ? undefined : Number(event.target.value);
              onChange(attempts.map((item) => item.key === attempt.key ? { ...item, marks } : item));
            }} />
          </label>}
          {['Failed','Absent','Cancelled'].includes(attempt.result) && <label className="office-field"><span><LocalText text="Result reason (optional)" /></span>
            <textarea maxLength={1000} value={attempt.reason ?? ''} onChange={event => onChange(attempts.map(item => item.key === attempt.key ? { ...item, reason: event.target.value } : item))} />
          </label>}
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

export function DmtEditor({ record, learnerName, vehicleClasses, busy, onSave, onClose, onSendSms }: {
  record: DmtRecord;
  learnerName: string;
  vehicleClasses:string;
  busy: boolean;
  onSave: (record: Pick<DmtRecord, 'revision' | 'details'> & DmtSubmissionOptions) => void;
  onSendSms: (notice: ExamNotice) => void;
  onClose: () => void;
}) {
  const { t: translateInterface } = useLocale();
  const [processing,setProcessing]=useState(false);
  const [options,setOptions]=useState<DmtSubmissionOptions>({notifyStudent:false,evidence:[]});
  const [written, setWritten] = useState(() => record.details.written.map((item, key) => ({ ...item, key })));
  const [practical, setPractical] = useState(() => record.details.practical.map((item, key) => ({ ...item, key })));

  const [selectedNotice, setSelectedNotice] = useState('');
  const today = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Colombo' }).format(new Date());
  const passed = written.some(attempt=>attempt.date && attempt.date<=today && attempt.result==='Passed');
  const classes=vehicleClasses.split(/[+,;/]/).map(code=>code.trim().toUpperCase());
  const certificateFields = [
    ...(!classes.some(code=>code==='D'||code==='CE') || record.details.certificateNumber ? [{key:'certificateNumber',dateKey:'certificateReceivedOn',label:'Certificate Number'} as const] : []),
    ...(classes.includes('D') ? [{key:'busCertificateNumber',dateKey:'busCertificateReceivedOn',label:'Bus certificate number'} as const] : []),
    ...(classes.includes('CE') ? [{key:'primeMoverCertificateNumber',dateKey:'primeMoverCertificateReceivedOn',label:'Prime mover certificate number'} as const] : []),
  ];
  const certificateDue = practical.some(attempt=>attempt.date && attempt.result!=='Cancelled' && Date.parse(attempt.date)-Date.parse(today)<=7*86_400_000);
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
      const exams = (items: AttemptField[]) => items.map(({ date, result, marks, reason }) => ({ date, result, ...(marks !== undefined && { marks }), ...(reason?.trim() && { reason: reason.trim() }) }));
      onSave({
        revision: record.revision,
        ...options,
        details: {
          reference: passed ? text('reference') : record.details.reference,
          ...(passed && {dsrNumber:text('dsrNumber'),dsrReceivedOn:text('dsrReceivedOn'),mtNumber:text('mtNumber'),mtReceivedOn:text('mtReceivedOn'),permitNumber:text('permitNumber')}),
          ...(certificateDue && Object.fromEntries(certificateFields.flatMap(({key,dateKey})=>[[key,text(key)],[dateKey,text(dateKey)]]))),
          permitReceivedOn: passed ? text('permitReceivedOn') : record.details.permitReceivedOn,
          retestOn: text('retestOn'),
          written: exams(written),
          practical: exams(practical),
        },
      });
    }}>
      <h2><LocalText text={"DMT record ·"} /> {learnerName}</h2>
      <fieldset className="dmt-edit-fields" disabled={busy}>
        <div className="office-fields">
          <label className="office-field"><span><LocalText text={"Next retest date"} /></span>
            <input type="date" name="retestOn" defaultValue={record.details.retestOn ?? ''} />
          </label>
        </div>
        <AttemptFields legend="Written test" attempts={written} onChange={setWritten} />
        {passed && <div className="office-fields">
          <label className="office-field"><span><LocalText text={"SM/MT reference"} /></span>
            <input name="reference" maxLength={64} defaultValue={record.details.reference ?? ''} />
          </label>
          <label className="office-field"><span><LocalText text="L permit number" /></span><input name="permitNumber" maxLength={64} defaultValue={record.details.permitNumber ?? ''}/></label>
          <label className="office-field"><span><LocalText text="DSR Number" /></span><input name="dsrNumber" maxLength={64} defaultValue={record.details.dsrNumber ?? ''}/></label>
          <label className="office-field"><span><LocalText text="DSR number received on" /></span><input type="date" name="dsrReceivedOn" max={today} defaultValue={record.details.dsrReceivedOn ?? ''}/></label>
          <label className="office-field"><span><LocalText text="MT Number" /></span><input name="mtNumber" maxLength={64} defaultValue={record.details.mtNumber ?? ''}/></label>
          <label className="office-field"><span><LocalText text="MT number received on" /></span><input type="date" name="mtReceivedOn" max={today} defaultValue={record.details.mtReceivedOn ?? ''}/></label>
          <label className="office-field"><span><LocalText text="L permit received on" /></span><input type="date" name="permitReceivedOn" defaultValue={record.details.permitReceivedOn ?? ''} max={today}/></label>
        </div>}
        <AttemptFields legend="Practical test" attempts={practical} onChange={setPractical} />
        {certificateDue && <div className="office-fields">{certificateFields.map(({key,dateKey,label})=><fieldset className="staff-branches" key={key}><legend><LocalText text={label}/></legend>
          <label className="office-field"><span><LocalText text={label}/></span><input name={key} maxLength={64} defaultValue={record.details[key] ?? ''}/></label>
          <label className="office-field"><span><LocalText text="Received on"/></span><input type="date" name={dateKey} max={today} defaultValue={record.details[dateKey] ?? ''}/></label>
        </fieldset>)}</div>}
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
      <DmtUpdateOptions options={options} onChange={setOptions} disabled={busy} onProcessing={setProcessing}/>
      <div className="office-actions">
        <button type="button" className="dmt-secondary" disabled={busy} onClick={onClose}><LocalText text={"Back to registrations"} /></button>
        <button type="submit" className="button-primary" disabled={busy||processing}>{translateInterface(busy ? 'Saving…' : 'Save DMT record')}</button>
      </div>
    </form>
  );
}
