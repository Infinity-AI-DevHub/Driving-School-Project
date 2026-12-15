'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Camera, ClipboardCheck, FileCheck, Upload } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { documentImage } from '../../lib/document-image';
import { PaymentPanel, type PaymentAccount } from './payment-panel';
import './front-desk-records.css';

export type Enquiry = { id: string; fullName: string; mobile: string; channel: string; notes: string; registrationId: string | null };

export function EnquiryDesk({ endpoint, onConvert }: { endpoint: string; onConvert: (item: Enquiry) => void }) {
  const { t: translateInterface } = useLocale();
  const [items, setItems] = useState<Enquiry[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submission = useRef('');
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<Enquiry[]>(endpoint, undefined, controller.signal).then(setItems).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [endpoint]);

  return <details className="card office-section desk-panel">
    <summary><ClipboardCheck size={20} aria-hidden="true" /> <LocalText text={"Enquiries"} /></summary>
    <form className="desk-form" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      submission.current ||= crypto.randomUUID();
      setBusy(true);
      setError('');
      void apiRequest(endpoint, { body: { id: submission.current, fullName: fields.get('fullName'), mobile: fields.get('mobile'),
        channel: fields.get('channel'), notes: fields.get('notes') } }).then(async () => {
        submission.current = '';
        form.reset();
        setItems(await apiRequest<Enquiry[]>(endpoint));
      }).catch((error: Error) => setError(error.message)).finally(() => setBusy(false));
    }}>
      <label className="office-field"><span><LocalText text={"Enquirer name"} /></span><input name="fullName" maxLength={160} required /></label>
      <label className="office-field"><span><LocalText text={"Contact number"} /></span><input name="mobile" maxLength={28} type="tel" required /></label>
      <label className="office-field"><span><LocalText text={"Channel"} /></span><select name="channel">
        {['Walk-in','Phone','Web','Other'].map((channel) => <option key={channel} value={channel}>{translateInterface(channel)}</option>)}
      </select></label>
      <label className="office-field"><span><LocalText text={"Notes (optional)"} /></span><input name="notes" maxLength={500} /></label>
      <button className="button-primary" disabled={busy}><LocalText text={"Record enquiry"} /></button>
    </form>
    {error && <p role="alert">{translateInterface(error)}</p>}
    {items?.length === 0 && <p><LocalText text={"No enquiries recorded at this branch."} /></p>}
    {items?.map((item) => <div className="desk-row" key={item.id}>
      <div><strong>{item.fullName}</strong><p>{translateInterface(item.channel)} · {item.mobile}</p>{item.notes && <p>{item.notes}</p>}</div>
      {item.registrationId ? <strong><LocalText text={"Registered · RS-"} />{item.registrationId.padStart(6,'0')}</strong> :
        <button type="button" className="dmt-secondary" onClick={() => onConvert(item)}><LocalText text={"Start registration"} /></button>}
    </div>)}
  </details>;
}

const documents = [
  ['photos', '5 black-and-white passport-size photos'],
  ['birth_certificate', 'Original birth certificate'],
  ['nic_copy', 'NIC copy'],
  ['licence_copy', 'Driving licence copy'],
  ['medical_certificate', 'Medical certificate'],
] as const;

type RecordData = PaymentAccount & { hasLicence: boolean; checklist: string[]; pages: number[] };

export function LearnerDeskRecord({ endpoint, reference, branchName, canWrite, onClose }: {
  endpoint: string; reference: string; branchName: string; canWrite: boolean; onClose: () => void;
}) {
  const { t: translateInterface } = useLocale();
  const [record, setRecord] = useState<RecordData>();
  const [view, setView] = useState<'documents' | 'payments'>('documents');
  const [page, setPage] = useState<{ number: number; jpeg: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<RecordData>(endpoint, undefined, controller.signal).then(setRecord).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [endpoint]);

  async function run(work: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await work(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Try again.'); }
    finally { setBusy(false); }
  }

  function attach(file: File, number: number) {
    void run(async () => {
      if (file.size > 15_000_000) throw new Error('Choose an image smaller than 15 MB.');
      const jpeg = await documentImage(file, 1250);
      await apiRequest(`${endpoint}/application`, { body: { page: number, jpeg } });
      setPage(undefined);
      setRecord(await apiRequest<RecordData>(endpoint));
      setNotice('Application page filed.');
    });
  }

  const required = documents.filter(([key]) => key !== 'licence_copy' || record?.hasLicence);
  const nextPage = Array.from({ length: 12 }, (_, index) => index + 1).find((number) => !record?.pages.includes(number));

  return <section className="card office-section desk-panel">
    <div className="section-heading">
      <div><h2>{record?.name ?? 'Learner record'}</h2><p>{reference} · {branchName}</p></div>
      <button type="button" className="dmt-secondary" onClick={onClose}><LocalText text={"Back to register"} /></button>
    </div>
    <div className="staff-segments" role="group" aria-label={translateInterface("Learner record sections")}>
      <button type="button" aria-pressed={view === 'documents'} onClick={() => { setView('documents'); }}><LocalText text={"Documents"} /></button>
      <button type="button" aria-pressed={view === 'payments'} onClick={() => { setView('payments'); setPage(undefined); }}><LocalText text={"Payments"} /></button>
    </div>
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    {notice && <p role="status" className="office-notice">{translateInterface(notice)}</p>}
    {!record && !error && <p role="status"><LocalText text={"Loading learner record…"} /></p>}
    {record && (view === 'documents' ? <>
      <h3><LocalText text={"Required documents ·"} /> {required.filter(([key]) => record.checklist.includes(key)).length}/{required.length} <LocalText text={"received"} /></h3>
      <div className="desk-checklist">
        {required.map(([key, label]) => <label key={key}>
          <input type="checkbox" checked={record.checklist.includes(key)} disabled={!canWrite || busy} onChange={(event) => {
            const received = event.target.checked;
            void run(async () => {
              await apiRequest(`${endpoint}/checklist`, { body: { type: key, received } });
              setRecord(await apiRequest<RecordData>(endpoint));
            });
          }} />
          <span><LocalText text={label} /></span>
        </label>)}
      </div>
      <section className="desk-panel desk-documents">
        <h3><FileCheck size={19} aria-hidden="true" /> <LocalText text={"Signed application"} /></h3>
        {!record.pages.length && <p><LocalText text={"No application pages filed."} /></p>}
        <div className="desk-file-actions">
          {record.pages.map((number) => <button type="button" key={number} className="dmt-secondary" disabled={busy} onClick={() => void run(async () => {
            const { jpeg } = await apiRequest<{ jpeg: string }>(`${endpoint}/application/${number}`);
            setPage({ number, jpeg });
          })}><LocalText text={"View page"} /> {number}</button>)}
        </div>
        {page && <Image className="desk-page-preview" src={`data:image/jpeg;base64,${page.jpeg}`} width={650} height={650}
          alt={`Signed application page ${page.number}`} unoptimized />}
        {canWrite && nextPage && <div className="desk-file-actions">
          {([['Take photo', Camera, 'environment'], ['Upload image', Upload, undefined]] as const).map(([label, Icon, capture]) =>
            <label className="desk-file-control" key={label}>
              <input type="file" aria-label={label} accept="image/*" capture={capture} disabled={busy} onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) attach(file, nextPage);
              }} />
              <Icon size={18} aria-hidden="true" />{label}
            </label>)}
        </div>}
      </section>
    </> : <PaymentPanel endpoint={endpoint} reference={reference} branchName={branchName}
      account={record} canWrite={canWrite} onRefresh={async () => setRecord(await apiRequest<RecordData>(endpoint))} />)}
  </section>;
}
