'use client';

import { LocalText, useLocale } from '../localization/locale';

import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { BranchPicker, OperationsShell, type WorkspaceAccount } from './operations-shell';
import { paymentMoney } from './payment-amounts';
import { PaymentPanel, type PaymentAccount } from './payment-panel';

type Branch = { id: string; name: string };
type Learner = { id: string; name: string; branchName: string; packageName: string | null; balance: number | null };
type Directory = { items: Learner[]; nextBefore?: string };
const reference = (id: string) => `RS-${id.padStart(6, '0')}`;

export function PaymentDesk() {
  const { t: translateInterface } = useLocale();
  const [account, setAccount] = useState<WorkspaceAccount>();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branch, setBranch] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const staff = await apiRequest<WorkspaceAccount>('/staff/me', undefined, controller.signal);
        setAccount(staff);
        if (staff.role !== 'front_desk' && staff.role !== 'owner') {
          setError('The payment desk is available to front-desk officers and owners.');
          return;
        }
        const items = await apiRequest<Branch[]>('/staff/branches', undefined, controller.signal);
        setBranches(items);
        const requested = new URLSearchParams(window.location.search).get('branch');
        setBranch(items.find(({ id }) => id === requested)?.id ?? items[0]?.id ?? '');
        if (!items.length) setError('There are no branches available to this account.');
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not load the payment desk.');
      }
    })();
    return () => controller.abort();
  }, []);
  return <OperationsShell account={account} loading={!account && !error} title={translateInterface("Payment desk")} description="Collect package payments and issue receipts."
    tools={branches.length > 0 && <BranchPicker branches={branches} value={branch} onChange={setBranch} fixed={account?.role === 'front_desk'} />}>
    {error ? <p className="staff-error" role="alert">{translateInterface(error)}</p> : branch ? <CashierBranch key={branch} branch={branch} /> : <p role="status"><LocalText text={"Opening payment desk…"} /></p>}
  </OperationsShell>;
}

function CashierBranch({ branch }: { branch: string }) {
  const { t: translateInterface } = useLocale();
  const [options] = useState(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search));
  const [overdue, setOverdue] = useState(options.get('overdue') === '1');
  const [searchInput, setSearchInput] = useState(options.get('search') ?? '');
  const [search, setSearch] = useState(searchInput);
  const [directory, setDirectory] = useState<Directory>();
  const [learner, setLearner] = useState<Learner>();
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [version, setVersion] = useState(0);
  const path = `/branches/${branch}/front-desk`;
  const learners = `${path}/cashier/learners?${new URLSearchParams({ search, ...(overdue && { overdue: '1' }) })}`;
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<Directory>(learners, undefined, controller.signal).then(setDirectory).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [learners, version]);

  async function older() {
    if (!directory?.nextBefore || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const next = await apiRequest<Directory>(`${learners}&before=${directory.nextBefore}`);
      setDirectory({ items: [...directory.items, ...next.items], nextBefore: next.nextBefore });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load more students.');
    } finally {
      setLoadingMore(false);
    }
  }

  if (learner) return <CashierLearner key={learner.id} endpoint={`${path}/learners/${learner.id}`} learner={learner} onClose={() => {
    setLearner(undefined);
    setVersion((current) => current + 1);
  }} />;

  return <section className="card office-section pos-directory">
    <div><h2><LocalText text={"Find a student"} /></h2><p><LocalText text={"Search by name or registration number."} /></p></div>
    <form className="pos-search" onSubmit={(event) => {
      event.preventDefault();
      setError('');
      setDirectory(undefined);
      setSearch(searchInput.trim());
      setVersion((current) => current + 1);
    }}>
      <div><Search size={19} aria-hidden="true" /><input type="search" autoComplete="off" aria-label={translateInterface("Student name or registration number")}
        placeholder={translateInterface("Name or RS-000123")} maxLength={160} value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /></div>
      <button type="submit" className="button-primary" disabled={loadingMore}><LocalText text={"Search"} /></button>
    </form>
    {overdue && <p><LocalText text="Overdue instalments" /> <button type="button" className="dmt-secondary" onClick={() => { setDirectory(undefined); setOverdue(false); }}><LocalText text="Show all students" /></button></p>}
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    {!directory && !error && <p role="status"><LocalText text={"Loading students…"} /></p>}
    {directory && !directory.items.length && <p role="status"><LocalText text={"No students match this search."} /></p>}
    {directory && directory.items.length > 0 && <ul className="pos-student-list">
      {directory.items.map((item) => <li key={item.id}><button type="button" onClick={() => setLearner(item)}>
        <span className="pos-student-icon" aria-hidden="true">{item.name.slice(0, 1)}</span>
        <span className="pos-student-name"><strong>{item.name}</strong><small>{reference(item.id)}{item.packageName && ` · ${item.packageName}`}</small></span>
        <strong className="pos-student-due">{item.balance === null ? 'No package' : item.balance === 0 ? 'Paid' : paymentMoney(item.balance)}</strong>
        <ArrowRight size={17} aria-hidden="true" />
      </button></li>)}
    </ul>}
    {directory?.nextBefore && <button type="button" className="dmt-secondary" disabled={loadingMore} onClick={() => void older()}><LocalText text={"Load more students"} /></button>}
  </section>;
}

function CashierLearner({ endpoint, learner, onClose }: { endpoint: string; learner: Learner; onClose: () => void }) {
  const { t: translateInterface } = useLocale();
  const [account, setAccount] = useState<PaymentAccount>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<PaymentAccount>(endpoint, undefined, controller.signal).then(setAccount).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [endpoint]);
  return <section className="card office-section desk-panel">
    <div className="section-heading"><div><h2>{learner.name}</h2><p>{reference(learner.id)}{learner.packageName && ` · ${learner.packageName}`}</p></div>
      <button type="button" className="dmt-secondary" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> <LocalText text={"Find another student"} /></button></div>
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    {!account && !error && <p role="status"><LocalText text={"Loading learner balance…"} /></p>}
    {account && <PaymentPanel endpoint={endpoint} reference={reference(learner.id)} branchName={learner.branchName} account={account}
      canWrite onRefresh={async () => setAccount(await apiRequest<PaymentAccount>(endpoint))} />}
  </section>;
}
