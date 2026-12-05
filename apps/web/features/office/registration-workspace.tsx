'use client';

import { FilePlus2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { BranchPicker, OperationsShell, type WorkspaceAccount } from './operations-shell';
import { LearningProgress, type ProgressReport } from './learning-progress';
import { DmtEditor, type DmtRecord, type ExamNotice } from './dmt-record';
import { StudentCard, type StudentCardData } from './student-card';
import { lkr } from '../pricing/catalog';
import { TraineeApplication } from './trainee-application';

type Branch = { id: string; name: string };
type Session = WorkspaceAccount & { branches: Branch[] };
type Registration = { id: string; reference: string; fullName: string; branchName: string; vehicleClasses: string; registeredOn: string; cardIssuedAt: string | null; pricing: { label: string; total: number } | null };
type Page = { items: Registration[]; nextBefore?: string };

function directory(branchId: string) {
  return `/branches/${branchId}/registrations`;
}

export function RegistrationWorkspace() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [branchId, setBranchId] = useState('');
  const [error, setError] = useState('');
  const [signIn, setSignIn] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadAccess() {
      try {
        const account = await apiRequest<WorkspaceAccount>('/staff/me', undefined, controller.signal);
        if (account.role === 'instructor') {
          setSession({ ...account, branches: [] });
          setError('Learner registration is available to front-desk, main office and owner accounts.');
          return;
        }
        const branches = await apiRequest<Branch[]>('/staff/branches', undefined, controller.signal);
        setSession({ ...account, branches });
        setBranchId(branches[0]?.id ?? '');
      } catch (error) {
        if (controller.signal.aborted) return;
        setSignIn(error instanceof ApiError && error.status === 401);
        setError(error instanceof Error ? error.message : 'Could not open registrations.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadAccess();
    return () => controller.abort();
  }, []);

  return (
    <OperationsShell account={session ?? undefined} title="Learner registrations"
      description="Manage branch applications, student cards and DMT records."
      tools={session?.branches.length ? <BranchPicker branches={session.branches} value={branchId} onChange={setBranchId} /> : undefined}>
      {loading && <p role="status">Checking staff access…</p>}
      {error && <div className="staff-error" role="alert">{error}{signIn && <> <Link href="/login" className="text-link">Sign in</Link></>}</div>}
      {session && session.role !== 'instructor' && (session.branches.length ? (
        <BranchRegistrations key={branchId} branchId={branchId} canWrite={session.role !== 'main_office'} canManageDmt={session.role !== 'front_desk'} />
      ) : <p>No branches are available to this account.</p>)}
    </OperationsShell>
  );
}

function BranchRegistrations({ branchId, canWrite, canManageDmt }: { branchId: string; canWrite: boolean; canManageDmt: boolean }) {
  const [results, setResults] = useState<Page | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [report, setReport] = useState<{ name: string; data: ProgressReport } | null>(null);
  const [dmt, setDmt] = useState<{ item: Registration; record: DmtRecord } | null>(null);
  const [card, setCard] = useState<StudentCardData | null>(null);
  const requestId = useRef('');
  const cardElement = useRef<HTMLElement>(null);

  useEffect(() => {
    if (card) cardElement.current?.focus();
  }, [card]);
  const endpoint = directory(branchId);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<Page>(endpoint, undefined, controller.signal).then(setResults).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [endpoint]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The request could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  function save(data: Record<string, unknown>) {
    void run(async () => {
      const item = await apiRequest<Registration>(endpoint, { body: { ...data, requestId: requestId.current } });
      setResults((current) => ({
        items: [item, ...(current?.items.filter(({ id }) => id !== item.id) ?? [])],
        nextBefore: current?.nextBefore,
      }));
      setMessage(`Registration ${item.reference} saved.`);
      setCreating(false);
    });
  }

  function issue(item: Registration) {
    void run(async () => {
      const issued = await apiRequest<Registration>(`${endpoint}/${item.id}/card`, { method: 'POST' });
      setResults((current) => current && { ...current, items: current.items.map((row) => row.id === issued.id ? issued : row) });
      setMessage(`Student card issued for ${issued.reference}.`);
      setCard(await apiRequest<StudentCardData>(`${endpoint}/${issued.id}/card`));
    });
  }

  function openDmt(item: Registration) {
    void run(async () => {
      const record = await apiRequest<DmtRecord>(`${endpoint}/${item.id}/dmt`);
      setCard(null);
      setDmt({ item, record });
    });
  }

  function saveDmt(update: Pick<DmtRecord, 'revision' | 'details'>) {
    if (!dmt) return;
    void run(async () => {
      await apiRequest<DmtRecord>(`${endpoint}/${dmt.item.id}/dmt`, { body: update });
      setMessage(`DMT record saved for ${dmt.item.reference}.`);
      setDmt(null);
    });
  }

  function sendExamSms(notice: ExamNotice) {
    if (!dmt) return;
    void run(async () => {
      const { status } = await apiRequest<{ status: 'sending' | 'accepted' | 'rejected' | 'unknown' }>(
        `${endpoint}/${dmt.item.id}/dmt/sms`, { body: notice },
      );
      const messages = {
        sending: 'The SMS request is being processed.',
        accepted: 'Text.lk accepted the SMS request.',
        rejected: 'Text.lk rejected the SMS request. Check the provider account before contacting the learner.',
        unknown: 'SMS status is uncertain. Check the Text.lk dashboard before sending another message.',
      };
      setMessage(messages[status]);
    });
  }

  function older() {
    void run(async () => {
      if (!results?.nextBefore) return;
      const page = await apiRequest<Page>(`${endpoint}?before=${results.nextBefore}`);
      setResults({ items: [...results.items, ...page.items], nextBefore: page.nextBefore });
    });
  }

  return (
    <div className="office-form">
      {error && <p className="staff-error" role="alert">{error}</p>}
      {message && <p className="office-notice" role="status">{message}</p>}
      {report ? <LearningProgress name={report.name} report={report.data} onClose={() => setReport(null)} /> : dmt ? (
        <DmtEditor record={dmt.record} learnerName={dmt.item.fullName} busy={busy} onSave={saveDmt} onSendSms={sendExamSms}
          onClose={() => { setDmt(null); setError(''); }} />
      ) : creating ? (
        <>
          <div className="section-heading">
            <h2>Application for a trainee</h2>
            <button type="button" className="button-primary" disabled={busy} onClick={() => { setCreating(false); setError(''); }}>Back to registrations</button>
          </div>
          <TraineeApplication save={save} busy={busy} />
        </>
      ) : (
        <section className="card office-section">
          <div className="section-heading">
            <h2>Branch register</h2>
            {canWrite && <button type="button" className="button-primary" disabled={!results || busy} onClick={() => {
              requestId.current = crypto.randomUUID();
              setCard(null);
              setMessage('');
              setCreating(true);
            }}><FilePlus2 size={17} /> New registration</button>}
          </div>
          {results ? (
            results.items.length ? (
              <ul className="staff-list registration-list">
                {results.items.map((item) => <li key={item.id}>
                  <div><strong>{item.fullName}</strong><span>{item.reference} · {item.vehicleClasses} · {item.registeredOn}</span>{item.pricing && <span>{item.pricing.label} · {lkr(item.pricing.total)}</span>}</div>
                  <div className="registration-row-actions">
                    <button type="button" className="dmt-secondary" disabled={busy} onClick={() => void run(async () => {
                      const data = await apiRequest<ProgressReport>(`${endpoint}/${item.id}/learning`);
                      setCard(null);
                      setReport({ name: item.fullName, data });
                    })}>Learning progress</button>
                    <Link className="dmt-secondary" href={`/staff/training?branch=${branchId}&learner=${item.id}`}>Training</Link>
                    {canManageDmt && <button type="button" className="dmt-secondary" disabled={busy} onClick={() => openDmt(item)}>DMT record</button>}
                    {item.cardIssuedAt ? <button type="button" className="button-primary" disabled={busy} onClick={() => void run(async () => {
                      setCard(await apiRequest<StudentCardData>(`${endpoint}/${item.id}/card`));
                    })}>View card</button> :
                      canWrite ? <button type="button" className="button-primary" disabled={busy} onClick={() => issue(item)}>Issue student card</button> :
                      <span className="operations-status" data-tone="pending">Card pending</span>}
                  </div>
                </li>)}
              </ul>
            ) : <p>No learner registrations in this branch.</p>
          ) : !error && <p role="status">Loading registrations…</p>}
          {results?.nextBefore && <button type="button" className="button-primary" disabled={busy} onClick={older}>Load older registrations</button>}
        </section>
      )}
      {card?.cardIssuedAt && (
        <section ref={cardElement} tabIndex={-1} className="card office-section student-card" aria-label="Issued student card">
          <div className="section-heading">
            <h2>Student card</h2>
            <button type="button" className="button-primary card-print" onClick={() => window.print()}>Print card</button>
          </div>
          <StudentCard card={card} />
        </section>
      )}
    </div>
  );
}
