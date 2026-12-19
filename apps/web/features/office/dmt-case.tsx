'use client';

import { LocalText, useLocale } from '../localization/locale';

import { BellRing, ClipboardCheck, FileText } from 'lucide-react';
import { documents as requirements } from './document-requirements';
import { useState } from 'react';
import { DmtUpdateOptions,type DmtSubmissionOptions } from './dmt-updates';

type Workflow = {
  revision: number;
  paperwork: 'Preparing' | 'Submitted' | 'Accepted';
  followUpOn: string | null;
  followUpNote: string;
  licenceNumber: string | null;
  licenceIssuedOn: string | null;
};

export type DmtCase = {
  workflow: Workflow;
  checklist: string[];
  requiredDocuments: string[];
  evidence: { type:string; page:number }[];
  signedPages: number[];
  hasLicence: boolean;
  smsEnabled: boolean;
  dispatches: { examType: string; date: string; status: string; automatic: number }[];
};

const statusLabels: Record<string, string> = {
  sending: 'Sending', accepted: 'Accepted by SMS provider', rejected: 'Rejected by SMS provider', unknown: 'Check with SMS provider',
};

export function DmtCasePanel({ record, busy, onSave, onDocuments }: {
  record: DmtCase;
  busy: boolean;
  onSave: (workflow: Workflow & DmtSubmissionOptions) => void;
  onDocuments: () => void;
}) {
  const { t: translateInterface } = useLocale();
  const [draft, setDraft] = useState(record.workflow);
  const [processing,setProcessing]=useState(false);
  const [options,setOptions]=useState<DmtSubmissionOptions>({notifyStudent:false,evidence:[]});
  const documents: { title: string; received: boolean; missingEvidence?: boolean }[] = requirements.filter(([key]) => record.requiredDocuments.includes(key))
    .map(([key, title]) => ({ title, received: record.checklist.includes(key) && record.evidence.some((item) => item.type === key), missingEvidence:record.checklist.includes(key) && !record.evidence.some((item) => item.type === key) }));
  documents.push({ title: 'Signed application', received: record.signedPages.length > 0 });

  return (
    <section className="card office-section dmt-case" aria-labelledby="dmt-case-title">
      <div className="section-heading">
        <div><h2 id="dmt-case-title"><LocalText text={"Paperwork & licence"} /></h2><p><LocalText text={"Track the learner’s application from document collection to DMT licence issuance."} /></p></div>
      </div>
      <div className="dmt-case-grid">
        <div className="dmt-case-pane">
          <h3><FileText size={18} aria-hidden="true" /> <LocalText text={"Required documents"} /></h3>
          <ul className="staff-list">
            {documents.map(({ title, received,missingEvidence }) => <li key={title}><strong><LocalText text={title} /></strong>
              <span className="operations-status" data-tone={received ? 'success' : 'pending'}>{translateInterface(received ? 'Received' : missingEvidence ? 'Evidence missing' : 'Missing')}</span>
            </li>)}
          </ul>
          <button type="button" className="dmt-secondary" onClick={onDocuments} disabled={busy}><LocalText text={"View branch documents"} /></button>
        </div>
        <form className="dmt-case-pane" onSubmit={(event) => {
          event.preventDefault();
          onSave({ ...draft,...options, licenceNumber: draft.licenceNumber?.trim() || null });
        }}>
          <h3><ClipboardCheck size={18} aria-hidden="true" /> <LocalText text={"Case tracking"} /></h3>
          <div className="dmt-case-fields">
            <label><LocalText text={"Paperwork status"} /><select value={draft.paperwork} onChange={(event) => setDraft({ ...draft, paperwork: event.target.value as Workflow['paperwork'] })}>
              <option value={"Preparing"}><LocalText text={"Preparing"} /></option><option value={"Submitted"}><LocalText text={"Submitted"} /></option><option value={"Accepted"}><LocalText text={"Accepted"} /></option>
            </select></label>
            <label><LocalText text={"Follow-up date"} /><input type="date" value={draft.followUpOn ?? ''} onChange={(event) => setDraft({ ...draft, followUpOn: event.target.value || null })} /></label>
            <label className="dmt-full-field"><LocalText text={"Follow-up or DMT paperwork notes"} /><textarea rows={3} maxLength={500} value={draft.followUpNote}
              onChange={(event) => setDraft({ ...draft, followUpNote: event.target.value })} /></label>
            <label><LocalText text={"Licence number"} /><input maxLength={64} value={draft.licenceNumber ?? ''} onChange={(event) => setDraft({ ...draft, licenceNumber: event.target.value || null })} /></label>
            <label><LocalText text={"Licence issue date"} /><input type="date" value={draft.licenceIssuedOn ?? ''} onChange={(event) => setDraft({ ...draft, licenceIssuedOn: event.target.value || null })} /></label>
          </div>
          <p><LocalText text={"Record the licence after DMT accepts the paperwork and the learner passes the practical exam."} /></p>
          <DmtUpdateOptions options={options} onChange={setOptions} disabled={busy} onProcessing={setProcessing}/>
          <button type="submit" className="button-primary" disabled={busy||processing}><LocalText text={"Save case"} /></button>
        </form>
      </div>
      <div className="dmt-case-pane">
        <h3><BellRing size={18} aria-hidden="true" /> <LocalText text={"Exam & retest reminders"} /></h3>
        <p>{record.smsEnabled
          ? 'SMS reminders are scheduled from 9:00 a.m. Sri Lanka time on the day before each saved exam or retest.'
          : 'Automatic SMS reminders are disabled in this environment.'}</p>
        {record.dispatches.length ? <ul className="staff-list">
          {record.dispatches.map((item) => <li key={`${item.examType}-${item.date}`}>
            <strong>{item.examType[0].toUpperCase() + item.examType.slice(1)} · {item.date}</strong>
            <span><LocalText text={item.automatic ? 'Automatic' : 'Manual'} /> · <LocalText text={statusLabels[item.status] ?? item.status} /></span>
          </li>)}
        </ul> : <p><LocalText text={"No SMS attempts recorded."} /></p>}
      </div>
    </section>
  );
}
