'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BadgeCheck, Banknote, CalendarDays, ClipboardList, Settings2, UsersRound } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { LocalText, useLocale } from '../localization/locale';
import './payroll.css';

type Basis = 'basic' | 'eligible' | 'gross';
type Policy = { employeeEpf: number; employerEpf: number; employerEtf: number; epfBasis: Basis; etfBasis: Basis; overtimeMultiplier: number; workMinutes: number; monthlyWorkDays: number; breakMinutes: number };
type Allowance = { label: string; amount: number; pensionable: boolean };
type Deduction = { label: string; amount: number };
type Profile = { enrolled: boolean; employeeNumber: string; jobTitle: string; payBasis: 'monthly' | 'daily' | 'hourly'; basicSalary: number; dailyRate: number; hourlyRate: number; workMinutes: number | null; overtime: boolean; allowances: Allowance[]; deductions: Deduction[] };
type Employee = { id: string; name: string; role: string; branches: string | null; settings: Profile | null; effectiveMonth: string | null; revision: number | null };
type Adjustment = { staffId: string; paidMinutes: number | null; paidDays: number | null; overtimeMinutes: number | null; unpaidDays: number; apit: number; earnings: number; earningsPensionable: boolean; deductions: number; note: string };
type Pay = { paidMinutes: number; paidDays: number; overtimeMinutes: number; unpaidDays: number; base: number; overtimePay: number; allowances: number; earnings: number; gross: number; epfBasis: number; etfBasis: number; employeeEpf: number; employerEpf: number; employerEtf: number; apit: number; otherDeductions: number; net: number; employerCost: number };
type Line = { id: string; name: string; branches: string | null; profile: Profile; pay: Pay; attendance: { days: number; regularMinutes: number; overtimeMinutes: number; openShifts: number }; adjustment?: Adjustment; issues: string[] };
type Run = { status: 'draft' | 'finalized' | 'paid'; revision: number; paymentReference: string | null; updatedAt: string; snapshot: { lines: Line[]; missing: { id: string; name: string }[] } };
type Workspace = { policy: { effectiveMonth: string | null; revision: number; settings: Policy }; employees: Employee[]; run: Run | null; history: { month: string; status: string }[]; audit: { action: string; actor: string; occurredAt: string }[] };

const blankProfile: Profile = { enrolled: true, employeeNumber: '', jobTitle: '', payBasis: 'monthly', basicSalary: 0, hourlyRate: 0, dailyRate: 0, workMinutes: null, overtime: false, allowances: [], deductions: [] };
const money = new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' });
const fmt = (cents: number) => money.format(cents / 100);
const monthNow = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit' }).format();
const toCents = (amount: FormDataEntryValue | null) => Math.round(Number(amount) * 100);

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="office-field"><span><LocalText text={label} /></span>{children}</label>;
}

function NumberField({ name, label, value, min = 0, max, step = 1 }: { name: string; label: string; value?: number | null; min?: number; max?: number; step?: number }) {
  return <Field label={label}><input name={name} type="number" defaultValue={value ?? ''} min={min} max={max} step={step} /></Field>;
}

function PaySettings({ policy, period, save, busy }: { policy: Workspace['policy']; period: string; save: (path: string, body: unknown) => void; busy: boolean }) {
  const p = policy.settings;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    save('/policy', { revision: policy.effectiveMonth === period ? policy.revision : 0, settings: {
      employeeEpf: toCents(form.get('employeeEpf')), employerEpf: toCents(form.get('employerEpf')),
      employerEtf: 300, epfBasis: form.get('epfBasis'), etfBasis: form.get('etfBasis'),
      breakMinutes: Number(form.get('breakMinutes')), monthlyWorkDays: Number(form.get('monthlyWorkDays')), workMinutes: Number(form.get('workMinutes')), overtimeMultiplier: toCents(form.get('overtimeMultiplier')),
    } });
  }
  return <form className="card hr-panel" onSubmit={submit}>
    <h2><LocalText text="Payroll settings" /></h2>
    <p className="hr-muted"><LocalText text="Settings apply from the selected month until a newer version takes effect." /> {policy.effectiveMonth && <strong>{policy.effectiveMonth}</strong>}</p>
    <fieldset className="office-fields" disabled={busy}>
      <NumberField name="employeeEpf" label="Employee EPF (%)" value={p.employeeEpf / 100} min={8} max={100} step={0.01} />
      <NumberField name="employerEpf" label="Employer EPF (%)" value={p.employerEpf / 100} min={12} max={100} step={0.01} />
      <Field label="Employer ETF (%)"><input value={p.employerEtf / 100} readOnly /></Field>
      {(['epfBasis', 'etfBasis'] as const).map((name) => <Field key={name} label={name === 'epfBasis' ? 'EPF earnings basis' : 'ETF earnings basis'}>
        <select name={name} defaultValue={p[name]}>
          <option value="eligible"><LocalText text="Base pay and marked eligible earnings" /></option>
          <option value="gross"><LocalText text="All gross earnings" /></option>
          <option value="basic"><LocalText text="Base pay only" /></option>
        </select>
      </Field>)}
      <NumberField name="workMinutes" label="Standard minutes per workday" value={p.workMinutes} min={60} max={1440} />
      <NumberField name="breakMinutes" label="Unpaid break minutes per attendance day" value={p.breakMinutes} max={180} />
      <NumberField name="monthlyWorkDays" label="Monthly salary deduction divisor (days)" value={p.monthlyWorkDays} min={1} max={31} />
      <NumberField name="overtimeMultiplier" label="Overtime rate multiplier" value={p.overtimeMultiplier / 100} min={1} max={10} step={0.01} />
    </fieldset>
    <p className="hr-muted"><LocalText text="Review the earnings included in EPF and ETF. Enter the APIT deduction for each employee during payroll review." /></p>
    <button className="button-primary" disabled={busy}><LocalText text="Save payroll settings" /></button>
  </form>;
}

function PayProfile({ employee, period, save, busy }: { employee: Employee; period: string; save: (path: string, body: unknown) => void; busy: boolean }) {
  const p = employee.settings ?? blankProfile;
  const [allowances, setAllowances] = useState(p.allowances);
  const [deductions, setDeductions] = useState(p.deductions);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save('/employees/' + employee.id, { revision: employee.effectiveMonth === period ? employee.revision : 0, settings: {
      enrolled: data.has('enrolled'), employeeNumber: data.get('employeeNumber'), jobTitle: data.get('jobTitle'), payBasis: data.get('payBasis'),
      basicSalary: toCents(data.get('basicSalary')), hourlyRate: toCents(data.get('hourlyRate')), dailyRate: toCents(data.get('dailyRate')),
      workMinutes: data.get('workMinutes') ? Number(data.get('workMinutes')) : null, overtime: data.has('overtime'), allowances, deductions,
    } });
  }
  return <form className="card hr-panel" onSubmit={submit}>
    <h2>{employee.name}</h2>
    <p className="hr-muted">{[employee.branches, employee.effectiveMonth].filter(Boolean).join(' · ')}</p>
    <fieldset className="office-fields" disabled={busy}>
      <label className="office-check"><input type="checkbox" name="enrolled" defaultChecked={p.enrolled} /> <LocalText text="Include in payroll" /></label>
      <label className="office-check"><input type="checkbox" name="overtime" defaultChecked={p.overtime} /> <LocalText text="Pay overtime" /></label>
      <Field label="Employee number"><input name="employeeNumber" maxLength={60} defaultValue={p.employeeNumber} /></Field>
      <Field label="Job title"><input name="jobTitle" maxLength={100} defaultValue={p.jobTitle} /></Field>
      <Field label="Pay basis"><select name="payBasis" defaultValue={p.payBasis}>
        <option value="monthly"><LocalText text="Monthly salary" /></option><option value="daily"><LocalText text="Daily rate" /></option><option value="hourly"><LocalText text="Hourly rate" /></option>
      </select></Field>
      <NumberField name="basicSalary" label="Monthly basic salary (LKR)" value={p.basicSalary / 100} step={0.01} />
      <NumberField name="dailyRate" label="Daily rate (LKR)" value={p.dailyRate / 100} step={0.01} />
      <NumberField name="hourlyRate" label="Hourly rate (LKR)" value={p.hourlyRate / 100} step={0.01} />
      <NumberField name="workMinutes" label="Employee workday minutes (optional)" value={p.workMinutes} min={60} max={1440} />
    </fieldset>
    <p className="hr-muted"><LocalText text="Leave employee workday minutes blank to use payroll settings. For monthly or daily pay, enter an hourly rate to override the calculated overtime base." /></p>
    <fieldset className="hr-components" disabled={busy}>
      <legend><LocalText text="Recurring allowances" /></legend>
      {allowances.map((item, index) => <div className="hr-component" key={index}>
        <ComponentFields item={item} change={(next) => setAllowances(allowances.map((row, i) => i === index ? { ...row, ...next } : row))} />
        <label className="office-check"><input type="checkbox" checked={item.pensionable} onChange={(event) => setAllowances(allowances.map((row, i) => i === index ? { ...row, pensionable: event.target.checked } : row))} /> <LocalText text="EPF / ETF eligible" /></label>
        <button type="button" className="dmt-secondary" onClick={() => setAllowances(allowances.filter((_, i) => i !== index))}><LocalText text="Remove" /></button>
      </div>)}
      {allowances.length < 20 && <button type="button" className="dmt-secondary" onClick={() => setAllowances([...allowances, { label: '', amount: 0, pensionable: true }])}><LocalText text="Add allowance" /></button>}
    </fieldset>
    <fieldset className="hr-components" disabled={busy}>
      <legend><LocalText text="Recurring deductions" /></legend>
      {deductions.map((item, index) => <div className="hr-component" key={index}>
        <ComponentFields item={item} change={(next) => setDeductions(deductions.map((row, i) => i === index ? next : row))} />
        <button type="button" className="dmt-secondary" onClick={() => setDeductions(deductions.filter((_, i) => i !== index))}><LocalText text="Remove" /></button>
      </div>)}
      {deductions.length < 20 && <button type="button" className="dmt-secondary" onClick={() => setDeductions([...deductions, { label: '', amount: 0 }])}><LocalText text="Add deduction" /></button>}
    </fieldset>
    <button className="button-primary" disabled={busy}><LocalText text="Save pay profile" /></button>
  </form>;
}

function ComponentFields({ item, change }: { item: Deduction; change: (item: Deduction) => void }) {
  return <>
    <Field label="Description"><input value={item.label} required maxLength={240} onChange={(event) => change({ ...item, label: event.target.value })} /></Field>
    <Field label="Amount (LKR)"><input type="number" min={0} step={0.01} value={item.amount / 100}
      onChange={(event) => change({ ...item, amount: toCents(event.target.value) })} /></Field>
  </>;
}

function AdjustmentForm({ employee, original, save, clear, busy }: { employee: Employee; original?: Adjustment; save: (row: Adjustment) => void; clear: () => void; busy: boolean }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const optional = (name: string) => form.get(name) === '' ? null : Number(form.get(name));
    save({ staffId: employee.id, paidMinutes: optional('paidMinutes'), paidDays: optional('paidDays'), overtimeMinutes: optional('overtimeMinutes'),
      unpaidDays: Number(form.get('unpaidDays')), apit: toCents(form.get('apit')), earnings: toCents(form.get('earnings')),
      earningsPensionable: form.has('earningsPensionable'), deductions: toCents(form.get('deductions')), note: String(form.get('note')) });
  }
  return <form className="card hr-panel" onSubmit={submit}>
    <h2>{employee.name}</h2>
    <p className="hr-muted"><LocalText text="Leave approved time blank to use kiosk attendance. Record approved leave, corrections or other exceptions in the reason." /></p>
    <fieldset className="office-fields" disabled={busy}>
      <NumberField name="paidMinutes" label="Approved regular minutes" value={original?.paidMinutes} max={44640} />
      <NumberField name="paidDays" label="Approved paid days" value={original?.paidDays} step={0.5} max={31} />
      <NumberField name="overtimeMinutes" label="Approved overtime minutes" value={original?.overtimeMinutes} max={44640} />
      <NumberField name="unpaidDays" label="Unpaid days for monthly salary" value={original?.unpaidDays} step={0.5} max={31} />
      <NumberField name="apit" label="APIT withholding (LKR)" value={(original?.apit ?? 0) / 100} step={0.01} />
      <NumberField name="earnings" label="Additional earnings (LKR)" value={(original?.earnings ?? 0) / 100} step={0.01} />
      <NumberField name="deductions" label="Additional deductions (LKR)" value={(original?.deductions ?? 0) / 100} step={0.01} />
      <label className="office-check"><input type="checkbox" name="earningsPensionable" defaultChecked={original?.earningsPensionable} /> <LocalText text="Additional earnings are EPF / ETF eligible" /></label>
      <Field label="Reason"><textarea name="note" required maxLength={240} defaultValue={original?.note} /></Field>
    </fieldset>
    <div className="office-actions">
      <button className="button-primary" disabled={busy}><LocalText text="Save and recalculate" /></button>
      {original && <button type="button" className="dmt-secondary" disabled={busy} onClick={clear}><LocalText text="Remove adjustment" /></button>}
    </div>
  </form>;
}

const payLabels: [keyof Pay, string][] = [
  ['base', 'Base pay'], ['allowances', 'Allowances'], ['overtimePay', 'Overtime pay'], ['earnings', 'Additional earnings'],
  ['gross', 'Gross pay'], ['epfBasis', 'EPF earnings base'], ['etfBasis', 'ETF earnings base'],
  ['employeeEpf', 'Employee EPF'], ['apit', 'APIT withholding'], ['otherDeductions', 'Other deductions'],
  ['net', 'Net pay'], ['employerEpf', 'Employer EPF'], ['employerEtf', 'Employer ETF'], ['employerCost', 'Employer cost'],
];

function downloadRegister(period: string, lines: Line[]) {
  const cell = (value: string | number) => {
    const text = String(value);
    return '"' + (/^[\s]*[=+@\-]/.test(text) && typeof value === 'string' ? "'" : '') + text.replaceAll('"', '""') + '"';
  };
  const rows = [['Employee number', 'Employee', 'Branches', ...payLabels.map(([, label]) => label)],
    ...lines.map((line) => [line.profile.employeeNumber, line.name, line.branches ?? '', ...payLabels.map(([key]) => line.pay[key] / 100)])];
  const url = URL.createObjectURL(new Blob(['\ufeff', rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `payroll-${period}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Payslip({ line, period, status }: { line: Line; period: string; status: Run['status'] }) {
  return <section className="card hr-panel hr-payslip">
    <div className="hr-panel-heading">
      <div><p className="hr-muted">Ruwansiri Driving School · {period} · <LocalText text={statusText[status]} /></p><h2>{line.name}</h2>
        <p className="hr-muted">{[line.profile.employeeNumber, line.profile.jobTitle, line.branches].filter(Boolean).join(' · ')}</p></div>
      {status !== 'draft' && <button type="button" className="dmt-secondary hr-print-button" onClick={() => window.print()}><LocalText text="Print payslip" /></button>}
    </div>
    <p className="hr-muted"><LocalText text="Paid days" /> {line.pay.paidDays} · <LocalText text="Regular minutes" /> {line.pay.paidMinutes} · <LocalText text="Overtime minutes" /> {line.pay.overtimeMinutes}</p>
    <dl className="hr-slip-lines">{payLabels.map(([key, label]) => <div key={key}><dt><LocalText text={label} /></dt><dd>{fmt(line.pay[key])}</dd></div>)}</dl>
    {(line.profile.allowances.length > 0 || line.profile.deductions.length > 0) && <dl className="hr-slip-lines">
      {[...line.profile.allowances, ...line.profile.deductions].map((item, index) => <div key={index}>
        <dt>{item.label}</dt><dd>{fmt(item.amount)}</dd>
      </div>)}
    </dl>}
    {line.adjustment && <p><LocalText text="Adjustment reason" /> · {line.adjustment.note}</p>}
  </section>;
}

const tabs = [{ id: 'run', label: 'Payroll run', icon: Banknote }, { id: 'employees', label: 'Employee pay', icon: UsersRound },
  { id: 'settings', label: 'Payroll settings', icon: Settings2 }, { id: 'audit', label: 'Audit history', icon: ClipboardList }] as const;
const statusText = { draft: 'Draft', finalized: 'Finalized', paid: 'Paid' };
const auditLabel: Record<string, string> = { 'policy.saved': 'Payroll settings saved', 'employee.saved': 'Pay profile saved', 'payroll.calculated': 'Payroll calculated', 'payroll.finalized': 'Payroll finalized', 'payroll.paid': 'Payroll payment recorded' };

export function PayrollWorkspace() {
  const { t } = useLocale();
  const [account, setAccount] = useState<WorkspaceAccount>();
  const [period, setPeriod] = useState(monthNow);
  const [workspace, setWorkspace] = useState<Workspace>();
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>('run');
  const [employeeId, setEmployeeId] = useState('');
  const [lineId, setLineId] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<WorkspaceAccount>('/staff/me', undefined, controller.signal).then(setAccount).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!period || account?.role !== 'owner') return;
    const controller = new AbortController();
    apiRequest<Workspace>(`/staff/hr/${period}`, undefined, controller.signal).then(setWorkspace).catch((error: Error) => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [account, period]);

  function changePeriod(value: string) {
    if (!value || value === period) return;
    setWorkspace(undefined);
    setPeriod(value);
    setEmployeeId('');
    setLineId('');
    setError('');
    setNotice('');
    setConfirm(false);
  }

  async function save(path: string, body: unknown) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/staff/hr/${period}${path}`, { body });
      setWorkspace(await apiRequest<Workspace>(`/staff/hr/${period}`));
      setConfirm(false);
      setNotice('Payroll workspace updated.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update payroll.');
    } finally {
      setBusy(false);
    }
  }

  const run = workspace?.run;
  const lines = run?.snapshot.lines ?? [];
  const employee = workspace?.employees.find((item) => item.id === employeeId);
  const line = lines.find((item) => item.id === lineId);
  const people = workspace?.employees.filter((item) => `${item.name} ${item.branches ?? ''} ${item.settings?.employeeNumber ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())) ?? [];
  const adjustEmployee = workspace?.employees.find((item) => item.id === lineId && item.settings?.enrolled);
  const adjustments = lines.flatMap((row) => row.adjustment ? [row.adjustment] : []);
  const totals = lines.reduce((total, { pay }) => ({ gross: total.gross + pay.gross, net: total.net + pay.net, employerCost: total.employerCost + pay.employerCost }), { gross: 0, net: 0, employerCost: 0 });
  const statutoryTotals = lines.reduce((total, { pay }) => ({
    employeeEpf: total.employeeEpf + pay.employeeEpf, employerEpf: total.employerEpf + pay.employerEpf,
    employerEtf: total.employerEtf + pay.employerEtf, apit: total.apit + pay.apit,
  }), { employeeEpf: 0, employerEpf: 0, employerEtf: 0, apit: 0 });
  const problemCount = lines.filter(({ issues }) => issues.length).length + (run?.snapshot.missing.length ?? 0);
  const closed = period < monthNow();
  const draft = !run || run.status === 'draft';

  return <OperationsShell account={account} loading={!account && !error} title="HR & payroll" description="Manage employee pay, review attendance and prepare monthly payroll.">
    {error && <p className="staff-error" role="alert">{t(error)}</p>}
    {notice && <p className="office-notice" role="status">{t(notice)}</p>}
    {account && account.role !== 'owner' && <p className="staff-error" role="alert"><LocalText text="Owner access is required for HR and payroll." /></p>}
    {account?.role === 'owner' && <div className="hr-workspace">
      <section className="hr-hero">
        <div><div className="hr-hero-label"><CalendarDays size={18} /><LocalText text="Monthly payroll" /></div>
          <h2><LocalText text="Pay period" /> <span>{period}</span></h2>
          {run && <span className="hr-status"><BadgeCheck size={16} /><LocalText text={statusText[run.status]} /></span>}
        </div>
        <Field label="Payroll month"><input type="month" min="2000-01" max="2099-12" value={period} disabled={busy} onChange={(event) => changePeriod(event.target.value)} /></Field>
      </section>
      <nav className="hr-tabs" aria-label={t('HR & payroll')}>
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setConfirm(false); }}>
          <Icon size={18} /><LocalText text={label} />
        </button>)}
      </nav>

      {!workspace && !error && <p role="status"><LocalText text="Loading payroll…" /></p>}
      {workspace && tab === 'settings' && <PaySettings key={`${period}:${workspace.policy.revision}:${workspace.policy.effectiveMonth}`} policy={workspace.policy} period={period} save={save} busy={busy} />}
      {workspace && tab === 'employees' && <div className="hr-columns">
        <section className="card hr-panel">
          <h2><LocalText text="Employee directory" /></h2>
          <Field label="Find employee"><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></Field>
          <ul className="hr-directory">{people.map((item) => <li key={item.id}><button type="button" aria-pressed={item.id === employeeId} disabled={busy} onClick={() => setEmployeeId(item.id)}>
            <strong>{item.name}</strong><span>{item.branches || t('School-wide')} · {t(!item.settings ? 'Needs pay profile' : item.settings.enrolled ? 'Enrolled' : 'Excluded')}</span>
          </button></li>)}</ul>
        </section>
        {employee && <PayProfile key={`${period}:${employee.id}:${employee.revision}:${employee.effectiveMonth}`} employee={employee} period={period} save={save} busy={busy} />}
      </div>}
      {workspace && tab === 'run' && <>
        <div className="hr-metrics">
          {([['Employees in run', lines.length], ['Gross pay', fmt(totals.gross)], ['Net pay', fmt(totals.net)], ['Employer cost', fmt(totals.employerCost)]] as const).map(([label, value]) =>
            <div className="card hr-metric" key={label}><span><LocalText text={label} /></span><strong>{value}</strong></div>)}
        </div>
        <section className="card hr-panel">
          <div className="hr-panel-heading"><div><h2><LocalText text="Monthly payroll register" /></h2>
            <p className="hr-muted"><LocalText text={draft ? 'Calculate a draft from saved pay profiles and attendance.' : 'This payroll has been finalized.'} /></p></div>
            <div className="office-actions">
              {draft && <button type="button" className="button-primary" disabled={busy} onClick={() => void save('/draft', { revision: run?.revision ?? 0, adjustments })}>
                <LocalText text={run ? 'Recalculate draft' : 'Generate draft'} /></button>}
              {run && !draft && <button type="button" className="dmt-secondary" onClick={() => downloadRegister(period, lines)}><LocalText text="Download payroll CSV" /></button>}
            </div>
          </div>
          {run?.snapshot.missing.length ? <p className="staff-error"><LocalText text="Missing pay profiles" /> · {run.snapshot.missing.map(({ name }) => name).join(', ')}</p> : null}
          {lines.length > 0 && <div className="hr-table-wrap"><table className="hr-table"><thead><tr>
            {['Employee', 'Attendance days', 'Gross pay', 'Net pay', 'Payroll review'].map((label) => <th key={label} scope="col"><LocalText text={label} /></th>)}
          </tr></thead><tbody>{lines.map((row) => <tr key={row.id}>
            <th scope="row">{row.name}<small>{row.branches}</small></th><td>{row.attendance.days}</td><td>{fmt(row.pay.gross)}</td><td>{fmt(row.pay.net)}</td>
            <td>{row.issues.map((issue) => <small key={issue} className="hr-issue">{t(issue)}</small>)}
              <button type="button" className="dmt-secondary" aria-pressed={lineId === row.id} onClick={() => setLineId(row.id)}><LocalText text="View breakdown" /></button></td>
          </tr>)}</tbody></table></div>}
          {run?.status === 'draft' && <div className="hr-finalize">
            {!closed && <p className="hr-muted"><LocalText text="Finalization opens after the month closes in Sri Lanka." /></p>}
            {!confirm ? <button className="dmt-secondary" type="button" disabled={busy || !closed || !lines.length || problemCount > 0}
              onClick={() => setConfirm(true)}><LocalText text="Review finalization" /></button> :
              <div className="office-actions"><p><LocalText text="Finalizing locks this payroll register and its payslips." /></p>
                <button className="dmt-secondary" type="button" onClick={() => setConfirm(false)} disabled={busy}><LocalText text="Cancel" /></button>
                <button className="button-primary" type="button" disabled={busy} onClick={() => void save('/finalize', { revision: run.revision })}><LocalText text="Finalize payroll" /></button>
              </div>}
          </div>}
          {run?.status === 'finalized' && <form className="hr-payment" onSubmit={(event) => {
            event.preventDefault();
            void save('/payment', { revision: run.revision, reference: new FormData(event.currentTarget).get('reference') });
          }}>
            <Field label="Payroll payment reference"><input name="reference" required maxLength={160} /></Field>
            <button className="button-primary" disabled={busy}><LocalText text="Record payment" /></button>
          </form>}
          {run?.status === 'paid' && <p><LocalText text="Payroll payment reference" /> · {run.paymentReference}</p>}
        </section>
        {lines.length > 0 && <section className="card hr-panel">
          <h2><LocalText text="Statutory totals" /></h2>
          <dl className="hr-slip-lines">{payLabels.filter(([key]) => key in statutoryTotals).map(([key, label]) =>
            <div key={key}><dt><LocalText text={label} /></dt><dd>{fmt(statutoryTotals[key as keyof typeof statutoryTotals])}</dd></div>)}
          </dl>
        </section>}
        {draft && run && adjustEmployee && <AdjustmentForm key={`${period}:${lineId}:${run.revision}`} employee={adjustEmployee}
          original={line?.adjustment} busy={busy} save={(row) => void save('/draft', { revision: run.revision, adjustments: [...adjustments.filter((item) => item.staffId !== row.staffId), row] })}
          clear={() => void save('/draft', { revision: run.revision, adjustments: adjustments.filter((item) => item.staffId !== lineId) })} />}
        {line && run && <Payslip line={line} period={period} status={run.status} />}
      </>}
      {workspace && tab === 'audit' && <div className="hr-columns">
        <section className="card hr-panel"><h2><LocalText text="Previous payroll runs" /></h2><ul className="hr-directory">
          {workspace.history.map((item) => <li key={item.month}><button type="button" disabled={busy} aria-pressed={item.month === period} onClick={() => changePeriod(item.month)}><strong>{item.month}</strong><span>{t(statusText[item.status as Run['status']] ?? item.status)}</span></button></li>)}
        </ul></section>
        <section className="card hr-panel"><h2><LocalText text="Audit history" /></h2>
          {workspace.audit.length === 0 && <p className="hr-muted"><LocalText text="No payroll activity for this month." /></p>}
          <ol className="hr-audit">{workspace.audit.map((item, index) => <li key={index}><strong>{t(auditLabel[item.action] ?? item.action)}</strong><span>{item.actor} · {new Date(item.occurredAt).toLocaleString()}</span></li>)}</ol>
        </section>
      </div>}
    </div>}
  </OperationsShell>;
}
