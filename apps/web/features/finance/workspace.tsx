'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, Banknote, CheckCircle2, ClipboardList, Landmark, LayoutDashboard, Plus, ReceiptText } from 'lucide-react';
import Link from 'next/link';
import { apiRequest } from '../../lib/api';
import { LocalText, useLocale } from '../localization/locale';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { AccountForm, BillForm, BranchOptions, CategoryForm, EntryForm, Field, MatchForm } from './forms';
import { directions, lkr, sourceNames, today, type Bill, type Ledger, type Movement, type Obligations, type Options } from './models';
import './finance.css';

type Filter = { from: string; to: string; branch?: string; q?: string; source?: string; direction?: string; status?: string; account?: string };
const tabs = [
  { id: 'overview', label: 'Cash flow', icon: LayoutDashboard }, { id: 'ledger', label: 'Transaction ledger', icon: ReceiptText },
  { id: 'bills', label: 'Bills and balances', icon: Banknote }, { id: 'accounts', label: 'Accounts and categories', icon: Landmark },
  { id: 'audit', label: 'Audit history', icon: ClipboardList },
] as const;
type Tab = (typeof tabs)[number]['id'];
type EntryMode = { bill?: Bill; refund?: Movement };

const totals = (days: Ledger['daily']) => days.reduce(
  (sum, day) => ({ incoming: sum.incoming + day.incoming, outgoing: sum.outgoing + day.outgoing,
    pending: sum.pending + day.pending, unassigned: sum.unassigned + day.unassigned }),
  { incoming: 0, outgoing: 0, pending: 0, unassigned: 0 },
);

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="card finance-panel"><h2><LocalText text={title} /></h2>{children}</section>;
}

function CashChart({ daily }: { daily: Ledger['daily'] }) {
  const { t } = useLocale();
  const months = new Map<string, { date: string; incoming: number; outgoing: number }>();
  for (const row of daily) {
    const date = row.date.slice(0, 7);
    const prior = months.get(date) ?? { date, incoming: 0, outgoing: 0 };
    months.set(date, { date, incoming: prior.incoming + row.incoming, outgoing: prior.outgoing + row.outgoing });
  }
  const buckets = months.size > 1 ? [...months.values()] : daily;
  const max = Math.max(1, ...buckets.map(({ incoming, outgoing }) => Math.max(incoming, outgoing)));
  return <Panel title="Cash flow over time">
    <div className="finance-legend"><span className="finance-key income"><LocalText text="Money in" /></span><span className="finance-key expense"><LocalText text="Money out" /></span></div>
    {!buckets.length ? <p className="finance-muted"><LocalText text="No transactions in this view." /></p> :
      <div className="finance-chart" aria-label={t('Cash flow over time')}>
        {buckets.map(({ date, incoming, outgoing }) => <div className="finance-bar-row" key={date}>
          <time dateTime={date}>{date.length === 7 ? date : date.slice(5)}</time>
          <div className="finance-bar-pair">
            <div className="income" title={t('Money in') + ' ' + lkr(incoming)} style={{ width: `${100 * incoming / max}%` }} />
            <div className="expense" title={t('Money out') + ' ' + lkr(outgoing)} style={{ width: `${100 * outgoing / max}%` }} />
          </div>
          <span className="finance-bar-amount">{lkr(incoming)} / {lkr(outgoing)}</span>
        </div>)}
      </div>}
  </Panel>;
}

function LedgerTable({ ledger, view }: { ledger: Ledger; view: (row: Movement) => void }) {
  const { t } = useLocale();
  if (!ledger.items.length) return <p className="finance-muted"><LocalText text="No transactions in this view." /></p>;
  return <div className="finance-table-wrap"><table className="finance-table">
    <thead><tr>{['Transaction', 'Branch', 'Amount', 'Settlement', 'Details'].map((name) => <th key={name} scope="col">{t(name)}</th>)}</tr></thead>
    <tbody>{ledger.items.map((row) => <tr key={row.source + ':' + row.id}>
      <th scope="row">{row.description}<small>{row.date} · {t(sourceNames[row.source] ?? row.source)}{row.reference ? ' · ' + row.reference : ''}</small></th>
      <td>{row.branchName ?? t('School-wide or unassigned')}</td>
      <td className={`finance-amount ${row.direction === 'transfer' ? '' : row.polarity === 1 ? 'income' : 'expense'}`}>
        {row.polarity === 1 ? '+' : '−'}{lkr(row.amount)}<small>{t(directions[row.direction])}</small></td>
      <td><span className={`finance-status ${!row.settled ? 'warning' : row.reconciledOn ? 'success' : ''}`}>
        {t(!row.settled ? 'Awaiting payment confirmation' : row.reconciledOn ? 'Reconciled' : row.account ? 'Settled' : 'Account unassigned')}</span></td>
      <td><button className="dmt-secondary" type="button" onClick={() => view(row)}><LocalText text="View transaction" /></button></td>
    </tr>)}</tbody>
  </table></div>;
}

function Detail({ row, options, save, busy, close, refund }: {
  row: Movement; options: Options; save: (path: string, data: unknown) => Promise<boolean>;
  busy: boolean; close: () => void; refund: (row: Movement) => void;
}) {
  const { t } = useLocale();
  const [reverseId] = useState(() => crypto.randomUUID());
  const [showReverse, setShowReverse] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [receiptError, setReceiptError] = useState('');
  async function loadReceipt() {
    try {
      const data = await apiRequest<{ jpeg: string }>(`/staff/finance/receipts/${row.source}/${row.id}`);
      setReceipt(data.jpeg);
    } catch (error) { setReceiptError(error instanceof Error ? error.message : 'Receipt is unavailable.'); }
  }
  return <section id="finance-transaction-detail" className="card finance-panel" aria-label={t('Transaction details')}>
    <div className="finance-heading">
      <div><p className="finance-muted">{t(sourceNames[row.source] ?? row.source)} · {row.id}</p><h2>{row.description}</h2></div>
      <button className="dmt-secondary" type="button" onClick={close} disabled={busy}><LocalText text="Close" /></button>
    </div>
    <dl className="finance-details">
      {([['Amount', lkr(row.amount)], ['Transaction date', row.date], ['Recorded date', row.recordedOn],
        ['Category', row.categoryName ? t(row.categoryName) : t('Internal transfer')], ['Branch', row.branchName ?? t('School-wide or unassigned')],
        ['Recorded by', row.actor], ['Reference', row.reference], ['Payment method', row.method ? t(row.method) : ''],
        ['Supplier bill', row.bill], ['Reverses', row.reverses], ['Refund receipt', row.refundReceipt]] as const).filter(([, value]) => value).map(([label, value]) =>
        <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className="office-actions">
      {row.hasReceipt && !receipt && <button type="button" className="dmt-secondary" onClick={() => void loadReceipt()}><LocalText text="Show receipt" /></button>}
      {row.source === 'learner' && <button type="button" className="dmt-secondary" onClick={() => refund(row)}><LocalText text="Record learner refund" /></button>}
      {row.source === 'manual' && !row.reversed && !row.reverses && <button type="button" className="dmt-secondary" aria-expanded={showReverse} onClick={() => setShowReverse(!showReverse)}><LocalText text="Reverse transaction" /></button>}
    </div>
    {receiptError && <p className="staff-error" role="alert">{t(receiptError)}</p>}
    {receipt && <div className="finance-receipt" role="img" aria-label={t('Receipt image')} style={{ backgroundImage: 'url(data:image/jpeg;base64,' + receipt + ')' }} />}
    {row.reversed && <p className="finance-muted"><LocalText text="A reversal has been posted for this transaction." /></p>}
    <MatchForm key={row.revision} row={row} options={options} save={save} busy={busy} />
    {showReverse && <form className="finance-subform" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void save('/entries/' + row.id.split(':')[0] + '/reverse', { id: reverseId, date: data.get('date'), reason: data.get('reason') }).then((result) => {
        if (result) setShowReverse(false);
      });
    }}>
      <h3><LocalText text="Post a reversing entry" /></h3>
      <fieldset className="office-fields" disabled={busy}>
        <Field label="Reversal date"><input type="date" name="date" defaultValue={today()} min={row.date} max={today()} required /></Field>
        <Field label="Reason"><input name="reason" required maxLength={180} /></Field>
      </fieldset>
      <button className="button-primary" disabled={busy}><LocalText text="Confirm reversal" /></button>
    </form>}
  </section>;
}

export function FinanceWorkspace() {
  const { t } = useLocale();
  const [user, setUser] = useState<WorkspaceAccount>();
  const [tab, setTab] = useState<Tab>('overview');
  const [filter, setFilter] = useState<Filter>(() => ({ from: today().slice(0, 7) + '-01', to: today() }));
  const [page, setPage] = useState(1);
  const [settings, setSettings] = useState<Options>();
  const [ledger, setLedger] = useState<Ledger>();
  const [obligations, setObligations] = useState<Obligations>();
  const [entry, setEntry] = useState<EntryMode>();
  const [selected, setSelected] = useState<Movement>();
  const [pendingVoid, setPendingVoid] = useState('');
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => Boolean(value))).toString();

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<WorkspaceAccount>('/staff/me', undefined, controller.signal).then(setUser).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (user?.role !== 'owner') return;
    const controller = new AbortController();
    apiRequest<Options>('/staff/finance/settings', undefined, controller.signal).then(setSettings).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [user, reload]);

  useEffect(() => {
    if (user?.role !== 'owner' || (tab !== 'overview' && tab !== 'ledger')) return;
    const controller = new AbortController();
    apiRequest<Ledger>(`/staff/finance/ledger?${query}&page=${page}`, undefined, controller.signal).then((result) => {
      setLedger(result);
      setSelected((row) => row && result.items.find((item) => item.id === row.id && item.source === row.source));
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [user, query, reload, page, tab]);

  useEffect(() => {
    if (user?.role !== 'owner' || (tab !== 'bills' && tab !== 'audit')) return;
    const controller = new AbortController();
    apiRequest<Obligations>('/staff/finance/obligations' + (filter.branch ? '?branch=' + encodeURIComponent(filter.branch) : ''), undefined, controller.signal)
      .then(setObligations).catch((error: Error) => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [user, filter.branch, reload, tab]);

  async function save(path: string, data: unknown) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/staff/finance' + path, { body: data });
      setReload((value) => value + 1);
      setNotice('Finance record saved.');
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save finance record.');
      return false;
    } finally { setBusy(false); }
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = Object.fromEntries([...form].map(([key, value]) => [key, String(value)]));
    if (!next.from || !next.to) return;
    setPage(1);
    setSelected(undefined);
    const nextQuery = new URLSearchParams(Object.entries(next).filter(([, value]) => Boolean(value))).toString();
    if (nextQuery !== query || page !== 1) setLedger(undefined);
    setFilter(next as Filter);
    setError('');
  }

  useEffect(() => {
    if (selected) document.getElementById('finance-transaction-detail')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  function switchTab(next: Tab) {
    setTab(next);
    setSelected(undefined);
    setEntry(undefined);
    setPage(1);
    setError('');
    setNotice('');
  }

  const total = totals(ledger?.daily ?? []);
  const exportUrl = `${process.env.NEXT_PUBLIC_API_ORIGIN ?? ''}/api/v1/staff/finance/export?${query}`;

  return <OperationsShell account={user} loading={!user && !error} title="Finance" description="Track school-wide and branch cash flow, expenses, balances and reconciliation.">
    {error && <p className="staff-error" role="alert">{t(error)}</p>}
    {notice && <p className="office-notice" role="status">{t(notice)}</p>}
    {user && user.role !== 'owner' && <p className="staff-error" role="alert"><LocalText text="Owner access is required for finance." /></p>}
    {user?.role === 'owner' && <div className="finance-workspace">
      <section className="finance-hero">
        <div><span><Landmark size={18} /><LocalText text="Finance" /></span><h2><LocalText text="Company cash book" /></h2>
          <p><LocalText text="Follow each receipt, payment and transfer to its source." /></p></div>
        <button type="button" className="button-primary" onClick={() => { switchTab('ledger'); setEntry({}); }} disabled={busy}>
          <Plus size={18} /><LocalText text="Record transaction" /></button>
      </section>
      <nav className="finance-tabs" aria-label={t('Finance')}>{tabs.map(({ id, label, icon: Icon }) =>
        <button type="button" key={id} disabled={busy} aria-pressed={tab === id} onClick={() => switchTab(id)}><Icon size={18} /><LocalText text={label} /></button>)}</nav>
      {!settings && !error && <p role="status"><LocalText text="Loading finance…" /></p>}
      {settings && (tab === 'overview' || tab === 'ledger') && <>
        {entry && <div className="finance-editor">
          <button type="button" className="dmt-secondary" disabled={busy} onClick={() => setEntry(undefined)}><LocalText text="Close transaction form" /></button>
          <EntryForm key={entry.bill?.id ?? entry.refund?.id ?? 'transaction'} options={settings} busy={busy} {...entry}
            save={async (path, data) => { const result = await save(path, data); if (result) setEntry(undefined); return result; }} />
        </div>}
        <form className="card finance-panel finance-filters" onSubmit={apply}>
          <Field label="From"><input type="date" name="from" defaultValue={filter.from} required /></Field>
          <Field label="To"><input type="date" name="to" defaultValue={filter.to} required /></Field>
          <Field label="Branch"><select name="branch" defaultValue={filter.branch ?? ''}><BranchOptions options={settings} all /></select></Field>
          <Field label="Transaction type"><select name="direction" defaultValue={filter.direction ?? ''}>
            <option value="">{t('All transactions')}</option>{Object.entries(directions).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
          </select></Field>
          <Field label="Source"><select name="source" defaultValue={filter.source ?? ''}><option value="">{t('All sources')}</option>
            {Object.entries(sourceNames).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></Field>
          <Field label="Settlement"><select name="status" defaultValue={filter.status ?? ''}><option value="">{t('All statuses')}</option>
            {[['settled', 'Settled'], ['pending', 'Awaiting payment confirmation'], ['unassigned', 'Account unassigned'], ['unreconciled', 'Unreconciled'], ['reconciled', 'Reconciled']].map(([key, label]) =>
              <option key={key} value={key}>{t(label)}</option>)}</select></Field>
          <Field label="Cash or bank account"><select name="account" defaultValue={filter.account ?? ''}><option value="">{t('All accounts')}</option>
            {settings.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
          <Field label="Find transaction"><input type="search" name="q" maxLength={100} defaultValue={filter.q ?? ''} /></Field>
          <div className="office-actions">
            <button className="button-primary" disabled={busy}><LocalText text="Apply filters" /></button>
            <a className="dmt-secondary" href={exportUrl}><LocalText text="Download CSV" /></a>
          </div>
        </form>
        {ledger && <>
          <div className="finance-metrics">
            {([['Money in', total.incoming, ArrowDownLeft, 'income'], ['Money out', total.outgoing, ArrowUpRight, 'expense'],
              ['Net cash flow', total.incoming - total.outgoing, Banknote, ''], ['Costs awaiting confirmation', total.pending, ClipboardList, '']] as const).map(([label, value, Icon, style]) =>
              <div className={`card finance-metric ${style}`} key={label}><span><Icon size={18} /><LocalText text={label} /></span><strong>{lkr(value)}</strong></div>)}
          </div>
          {total.unassigned > 0 && <div className="finance-banner"><CheckCircle2 size={20} />
            <span><strong>{lkr(total.unassigned)}</strong> <LocalText text="in settled transactions still needs an account." /></span></div>}
          {tab === 'overview' && <div className="finance-columns">
            <CashChart daily={ledger.daily} />
            <Panel title="Cash flow by category">
              {ledger.categories.length === 0 ? <p className="finance-muted"><LocalText text="No transactions in this view." /></p> :
                <ul className="finance-list">{ledger.categories.map((item) => <li key={item.category + item.direction}>
                  <span>{t(item.name)}<small>{t(directions[item.direction])}</small></span>
                  <strong className={item.direction === 'in' ? 'income' : 'expense'}>{lkr(item.amount)}</strong>
                </li>)}</ul>}
            </Panel>
          </div>}
          <Panel title={tab === 'overview' ? 'Recent transactions' : 'Transaction ledger'}>
            {tab === 'overview' ? <LedgerTable ledger={{ ...ledger, items: ledger.items.slice(0, 8) }} view={(row) => { switchTab('ledger'); setSelected(row); }} /> :
              <LedgerTable ledger={ledger} view={setSelected} />}
            {tab === 'ledger' && (page > 1 || ledger.hasMore) && <div className="office-actions finance-pagination">
              <button type="button" className="dmt-secondary" disabled={page === 1} onClick={() => { setLedger(undefined); setPage(page - 1); }}><LocalText text="Previous" /></button>
              <span>{page}</span>
              <button type="button" className="dmt-secondary" disabled={!ledger.hasMore} onClick={() => { setLedger(undefined); setPage(page + 1); }}><LocalText text="Next" /></button>
            </div>}
          </Panel>
        </>}
        {!ledger && !error && <p role="status"><LocalText text="Loading transactions…" /></p>}
        {selected && !entry && <Detail key={selected.source + ':' + selected.id} row={selected} options={settings} save={save} busy={busy}
          close={() => setSelected(undefined)} refund={(row) => setEntry({ refund: row })} />}
      </>}
      {settings && tab === 'accounts' && <div className="finance-columns">
        <Panel title="Finance accounts">
          {settings.accounts.length === 0 && <p className="finance-muted"><LocalText text="No finance accounts yet." /></p>}
          <ul className="finance-list">{settings.accounts.map((account) => <li key={account.id}>
            <span><strong>{account.name}</strong><small>{account.branchName ?? t('School-wide or unassigned')} · {account.openedOn}</small>
              <small>{t('Opening balance')} {lkr(account.opening)} · {account.unmatched} {t('unreconciled')}</small></span><strong>{lkr(account.balance)}</strong>
          </li>)}</ul>
        </Panel>
        <AccountForm options={settings} save={save} busy={busy} />
        <Panel title="Finance categories"><ul className="finance-list">{settings.categories.map((category) => <li key={category.code}><span>{t(category.name)}</span><small>{t(directions[category.direction])}</small></li>)}</ul></Panel>
        <CategoryForm save={save} busy={busy} />
      </div>}
      {settings && tab === 'bills' && <>
        <form className="card finance-panel" onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setFilter({ ...filter, branch: String(form.get('branch')) });
        }}><div className="office-actions">
          <Field label="Branch"><select name="branch" defaultValue={filter.branch ?? ''}><BranchOptions options={settings} all /></select></Field>
          <button className="dmt-secondary"><LocalText text="Apply filters" /></button>
        </div></form>
        {obligations && <div className="finance-metrics obligations">
          {([['Supplier bills outstanding', obligations.payable], ['Overdue supplier bills', obligations.overdue], ['Learner balances outstanding', obligations.receivable]] as const).map(([label, value]) =>
            <div className="card finance-metric" key={label}><span><LocalText text={label} /></span><strong>{lkr(value)}</strong></div>)}
        </div>}
        <div className="finance-columns">
          <Panel title="Supplier bills">
            {!obligations?.bills.length && <p className="finance-muted"><LocalText text="No supplier bills in this view." /></p>}
            <ul className="finance-list">{obligations?.bills.map((bill) => <li key={bill.id}><div>
              <strong>{bill.supplier} · {bill.invoice}</strong><small>{bill.description}</small>
              <small>{t('Due date')} {bill.dueOn} · {bill.branchName ?? t('School-wide or unassigned')}</small>
              <small>{bill.voided ? t('Voided') : lkr(bill.balance) + ' ' + t('outstanding')}</small>
              {!bill.voided && bill.balance > 0 && <div className="office-actions">
                <button type="button" className="dmt-secondary" onClick={() => { switchTab('ledger'); setEntry({ bill }); }}><LocalText text="Pay supplier bill" /></button>
                {bill.paid === 0 && <button type="button" className="dmt-secondary" disabled={busy} onClick={() => {
                  if (pendingVoid !== bill.id) { setPendingVoid(bill.id); return; }
                  void save('/bills/' + bill.id + '/void', {}).then(() => setPendingVoid(''));
                }}><LocalText text={pendingVoid === bill.id ? 'Confirm void' : 'Void bill'} /></button>}
              </div>}
            </div><strong>{lkr(bill.amount)}</strong></li>)}</ul>
          </Panel>
          <BillForm options={settings} save={save} busy={busy} />
        </div>
        <Panel title="Learner balances"><ul className="finance-list">{obligations?.receivables.map((row) => <li key={row.id}>
          <span><strong>{row.name}</strong><small>RS-{row.id.padStart(6, '0')} · {row.branchName}</small></span><strong>{lkr(row.balance)}</strong>
        </li>)}</ul>
        {obligations && obligations.receivables.length === 0 && <p className="finance-muted"><LocalText text="No outstanding learner balances in this view." /></p>}
        <Link className="text-link" href="/office/payments"><LocalText text="Open learner payments" /></Link></Panel>
      </>}
      {tab === 'audit' && <Panel title="Finance audit history">
        {!obligations?.audit.length && <p className="finance-muted"><LocalText text="No finance activity yet." /></p>}
        <ul className="finance-list">{obligations?.audit.map((row) => <li key={row.id}><span><strong>{t(auditLabels[row.action] ?? row.action)}</strong>
          <small>{row.actor} · {t(sourceNames[row.source] ?? row.source)} · {row.target}</small></span><time dateTime={row.at}>{new Date(row.at).toLocaleString()}</time></li>)}</ul>
      </Panel>}
    </div>}
  </OperationsShell>;
}

const auditLabels: Record<string, string> = {
  'account.created': 'Finance account created', 'category.created': 'Finance category created', 'bill.created': 'Supplier bill created',
  'bill.voided': 'Supplier bill voided', 'entry.recorded': 'Transaction posted', 'entry.reversed': 'Transaction reversed',
  'entry.reconciled': 'Transaction reconciled', 'entry.confirmed': 'Settlement saved', 'match.removed': 'Settlement match removed',
};
