'use client';

import { LocalText, useLocale } from '../localization/locale';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { slotTime } from '../training/training-data';
import { SettingsPanel } from './settings-panel';
import './settings.css';

export function StaffSettings({ reviews = false }: { reviews?: boolean }) {
  const { t: translateInterface } = useLocale();
  const [account, setAccount] = useState<WorkspaceAccount>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<WorkspaceAccount>('/staff/me', undefined, controller.signal).then(setAccount).catch((failure: Error) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, []);

  return <OperationsShell account={account} loading={!account && !error} title={reviews ? 'Contact approvals' : 'Settings'}
    description={reviews ? 'Verify contact requests and review past decisions.' : 'Manage your profile, security and appearance.'}>
    {error ? <p role="alert" className="staff-error">{translateInterface(error)}</p> : !account ? <p role="status"><LocalText text={"Opening settings…"} /></p> :
      reviews ? account.role === 'owner' ? <ContactReviews /> : <p role="alert"><LocalText text={"Only owners can review contact changes."} /></p> :
        <SettingsPanel audience="staff" onName={(displayName) => setAccount({ ...account, displayName })} />}
  </OperationsShell>;
}

type Review = {
  id: string; audience: 'staff' | 'student'; accountId: string; name: string | null; field: 'email' | 'mobile';
  previous: string | null; proposed: string; status: 'pending' | 'approved' | 'rejected'; requestedAt: string;
  reviewedAt: string | null; reviewer: string | null;
};
type Page = { items: Review[]; nextBefore?: string };

function ContactReviews() {
  const { t: translateInterface } = useLocale();
  const [view, setView] = useState<'pending' | 'history'>('pending');
  const [result, setResult] = useState<Page>();
  const [verified, setVerified] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const url = `/settings/contact-reviews/list?view=${view}`;
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<Page>(url, undefined, controller.signal).then(setResult).catch((failure: Error) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [url]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await work(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The request could not be completed.'); }
    finally { setBusy(false); }
  }

  return <section className="card settings-card">
    <div className="settings-options" role="group" aria-label={translateInterface("Contact review queue")}>
      {(['pending','history'] as const).map((tab) => <button key={tab} type="button" aria-pressed={view === tab} disabled={busy} onClick={() => {
        if (tab === view) return;
        setResult(undefined);
        setVerified({});
        setNotice('');
        setError('');
        setView(tab);
      }}>{translateInterface(tab === 'pending' ? 'Awaiting review' : 'Decision history')}</button>)}
    </div>
    {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
    {notice && <p className="office-notice" role="status">{translateInterface(notice)}</p>}
    {!result && !error && <p role="status"><LocalText text={"Loading contact changes…"} /></p>}
    {result?.items.length === 0 && <p>{view === 'pending' ? 'No contact requests are awaiting review.' : 'No reviewed contact requests.'}</p>}
    {result?.items.map((item) => <article key={item.id} className="settings-review">
      <div className="section-heading"><div><h2>{item.name ?? item.accountId}</h2>
        <p>{item.audience === 'student' ? `Student · RS-${item.accountId.padStart(6,'0')}` : 'Staff'} · {slotTime(item.requestedAt)}</p></div>
        <span className="operations-status" data-tone={item.status === 'approved' ? 'success' : 'pending'}><LocalText text={item.status} /></span>
      </div>
      <dl><div><dt><LocalText text={"Previous"} /> {item.field === 'email' ? 'email' : 'mobile'}</dt><dd>{item.previous ?? 'None'}</dd></div>
        <div><dt><LocalText text={"Requested"} /> {item.field === 'email' ? 'email' : 'mobile'}</dt><dd>{item.proposed}</dd></div></dl>
      {item.reviewedAt && <p><LocalText text={"Reviewed by"} /> {item.reviewer ?? 'Owner'} · {slotTime(item.reviewedAt)}</p>}
      {item.status === 'pending' && <>
        <label className="office-check"><input type="checkbox" disabled={busy} checked={Boolean(verified[item.id])}
          onChange={(event) => setVerified({ ...verified, [item.id]: event.target.checked })} /> <LocalText text={"I verified that the account holder controls the requested contact."} /></label>
        <div className="settings-options">
          {(['approve','reject'] as const).map((decision) => <button type="button" key={decision}
            disabled={busy || (decision === 'approve' && !verified[item.id])} onClick={() => void run(async () => {
              await apiRequest(`/settings/contact-reviews/${item.id}`, { body: decision === 'approve' ? { decision, verified: true } : { decision } });
              setResult(await apiRequest<Page>(url));
              setNotice(decision === 'approve' ? 'Contact approved and updated.' : 'Request rejected.');
            })}>{decision === 'approve' ? 'Approve change' : 'Reject request'}</button>)}
        </div>
      </>}
    </article>)}
    {result?.nextBefore && <button type="button" className="dmt-secondary" disabled={busy} onClick={() => void run(async () => {
      const next = await apiRequest<Page>(`${url}&before=${result.nextBefore}`);
      setResult({ items: [...result.items, ...next.items], nextBefore: next.nextBefore });
    })}><LocalText text={"Load more"} /></button>}
  </section>;
}
