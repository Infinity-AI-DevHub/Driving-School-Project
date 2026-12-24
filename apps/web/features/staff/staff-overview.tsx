'use client';

import { LocalText, useLocale } from '../localization/locale';

import { Activity, ArrowRight, Building2, CalendarDays, CarFront, ClipboardCheck, KeyRound, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { AssignedBranch, type StaffRole } from '../office/operations-shell';
import './staff-overview.css';

type Branch = { id: string; name: string };
type Metric = 'registrations' | 'recorded' | 'completed';
const metricLabels: Record<Metric, string> = { registrations: 'Registrations', recorded: 'Records added', completed: 'Completed lessons' };
type ActivityRow = { branch: string; day: string; metric: Metric; count: number };
type Overview = {
  first: string; today: string; days: number; activity: ActivityRow[];
  storage?: {usedBytes:number|null;limitBytes:number};
  summary: {
    bookingsToday: number; inProgress: number; upcoming: number; handoversWaiting: number; vehiclesOut: number;
    totalLearners: number; overduePayments: number; vehicles: number; cardsPending: number; writtenScheduled: number; practicalScheduled: number;
  };
};
const heading = {
  owner: 'School performance',
  front_desk: 'Branch activity',
  main_office: 'Exams and training',
  instructor: 'Your training activity',
};
const fullDayLabel = new Intl.DateTimeFormat('en-LK', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dayLabel = new Intl.DateTimeFormat('en-LK', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayMs = 86_400_000;
const formatDay = (time: number) => fullDayLabel.format(new Date(time));

function chartPeriods(overview: Overview, metric: Metric) {
  const size = overview.days <= 7 ? 1 : Math.ceil(overview.days / 6);
  const label = overview.days > 365 ? new Intl.DateTimeFormat('en-LK', { month: 'short', year: '2-digit', timeZone: 'UTC' }) : dayLabel;
  const start = Date.parse(overview.first);
  return Array.from({ length: Math.ceil(overview.days / size) }, (_, index) => {
    const from = start + index * size * dayMs;
    const to = Math.min(Date.parse(overview.today), from + (size - 1) * dayMs);
    const value = overview.activity.reduce((sum, row) => {
      const day = Date.parse(row.day);
      return row.metric === metric && day >= from && day <= to ? sum + Number(row.count) : sum;
    }, 0);
    return { value, label: label.format(new Date(from)), range: from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}` };
  });
}

export function StaffOverview({ role, name, branches }: { role: StaffRole; name: string; branches: Branch[] }) {
  const { t: translateInterface } = useLocale();
  const [branch, setBranch] = useState('');
  const [days, setDays] = useState<7 | 30 | 90 | 'all'>('all');
  const [metric, setMetric] = useState<Metric>(role === 'instructor' ? 'completed' : 'registrations');
  const [selected, setSelected] = useState<number>();
  const [request, setRequest] = useState<{ key: string; data?: Overview; error?: string }>();
  const frontDesk = role === 'front_desk';
  const query = new URLSearchParams({ days: String(days), ...(branch && { branch }) }).toString();
  const data = request?.key === query ? request.data : undefined;
  const error = request?.key === query ? request.error : undefined;

  useEffect(() => {
    const controller = new AbortController();
    let checking = false;
    async function refresh() {
      if (checking || controller.signal.aborted) return;
      checking = true;
      try {
        const data = await apiRequest<Overview>(`/staff/overview?${query}`, undefined, controller.signal);
        if (!controller.signal.aborted) setRequest({ key: query, data });
      } catch (error) {
        if (!controller.signal.aborted) setRequest({ key: query, error: error instanceof Error ? error.message : 'Could not load branch activity.' });
      } finally { checking = false; }
    }
    void refresh();
    const visibleRefresh = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(visibleRefresh, 15000);
    window.addEventListener('focus', visibleRefresh);
    window.addEventListener('online', visibleRefresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener('focus', visibleRefresh); window.removeEventListener('online', visibleRefresh); };
  }, [query]);

  const [gpsAttention, setGpsAttention] = useState<{ branch: string; count: number | null }>();
  useEffect(() => {
    if (role !== 'owner') return;
    const controller = new AbortController();
    const suffix = branch ? `?branch=${encodeURIComponent(branch)}` : '';
    let checking = false;
    async function refresh() {
      if (checking || controller.signal.aborted) return;
      checking = true;
      try {
        const { vehicles } = await apiRequest<{ vehicles: { linked: boolean; stale: boolean | null; deviceStatus: string | null; position: unknown }[] }>(`/staff/gps/fleet${suffix}`, undefined, controller.signal);
        if (!controller.signal.aborted) setGpsAttention({ branch, count: vehicles.filter(vehicle => vehicle.linked && (vehicle.stale || vehicle.deviceStatus === 'offline' || !vehicle.position)).length });
      } catch {
        if (!controller.signal.aborted) setGpsAttention({ branch, count: null });
      } finally { checking = false; }
    }
    void refresh();
    const visibleRefresh = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(visibleRefresh, 15000);
    window.addEventListener('focus', visibleRefresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener('focus', visibleRefresh); };
  }, [branch, role]);

  const branchParam = branch ? `&branch=${encodeURIComponent(branch)}` : '';

  const total = (type: Metric) => data?.activity.reduce((sum, row) => row.metric === type ? sum + Number(row.count) : sum, 0) ?? 0;
  const periodNote = days === 'all' ? 'All time' : translateInterface('Last {days} days').replace('{days}', String(days));
  const practical = [
    { label: 'Lessons today', value: data?.summary.bookingsToday, icon: CalendarDays, href: '/staff/training' },
    { label: 'Lessons in progress', value: data?.summary.inProgress, icon: Activity, href: '/staff/training' },
    { label: 'Upcoming lessons', value: data?.summary.upcoming, note: 'Next 7 days', icon: CalendarDays, href: '/staff/training' },
    { label: 'Vehicles out', value: data?.summary.vehiclesOut, icon: CarFront, href: '/staff/vehicles' },
  ];
  const totalLearners = { label: 'Total registered learners', value: data?.summary.totalLearners, note: 'All registration dates', icon: UsersRound, href: '/office/registration' };
  const metrics = role === 'owner' ? [
    totalLearners,
    { label: days === 'all' ? 'Registrations' : 'New registrations', value: data && total('registrations'), note: periodNote, icon: UsersRound, href: '/office/registration' },
    { label: 'Lessons completed', value: data && total('completed'), note: periodNote, icon: ClipboardCheck, href: '/staff/training' },
    { label: 'Upcoming lessons', value: data?.summary.upcoming, note: 'Next 7 days', icon: CalendarDays, href: '/staff/training' },
    { label: 'Vehicles out', value: data?.summary.vehiclesOut, note: data ? translateInterface('Of {count} fleet vehicles').replace('{count}', String(data.summary.vehicles)) : undefined, icon: CarFront, href: '/staff/vehicles' },
  ] : role === 'front_desk' ? [
    totalLearners,
    { label: days === 'all' ? 'Registrations' : 'New registrations', value: data && total('registrations'), note: periodNote, icon: UsersRound, href: '/office/registration' },
    { label: 'Cards to issue', value: data?.summary.cardsPending, icon: ClipboardCheck, href: '/office/registration' },
    { label: 'Keys awaiting release', value: data?.summary.handoversWaiting, icon: KeyRound, href: '/staff/vehicles' },
    practical[3],
  ] : role === 'main_office' ? [
    totalLearners,
    { label: 'Written exams', value: data?.summary.writtenScheduled, note: 'Next 7 calendar days', icon: CalendarDays, href: '/office/registration' },
    { label: 'Practical exams', value: data?.summary.practicalScheduled, note: 'Next 7 calendar days', icon: ClipboardCheck, href: '/office/registration' },
    { label: days === 'all' ? 'Registrations' : 'New registrations', value: data && total('registrations'), note: periodNote, icon: UsersRound, href: '/office/registration' },
    { label: 'Cards to issue', value: data?.summary.cardsPending, icon: ClipboardCheck, href: '/office/registration' },
    { label: 'Keys awaiting release', value: data?.summary.handoversWaiting, icon: KeyRound, href: '/staff/vehicles' },
    practical[2],
    practical[3],
  ] : practical;
  const periods = data ? chartPeriods(data, metric) : [];
  const max = Math.max(1, ...periods.map(({ value }) => value));
  const selection = selected === undefined ? undefined : periods[selected];
  const branchTotals = branches.filter(({ id }) => !branch || id === branch).map((item) => ({
    ...item, value: data?.activity.reduce((sum, row) => row.branch === item.id && row.metric === metric ? sum + Number(row.count) : sum, 0) ?? 0,
  })).sort((a, b) => b.value - a.value);
  const branchMax = Math.max(1, ...branchTotals.map(({ value }) => value));

  return <section className="staff-insights" aria-label={translateInterface(heading[role])}>
    <header className="staff-feature-banner staff-insights-hero">
      <div><span>{name}</span><h2>{translateInterface(heading[role])}</h2>
        <p>{translateInterface(role === 'owner' ? 'Monitor enrolment, lessons and fleet activity across your branches.' : 'See what needs your attention and open the relevant workspace.')}</p></div>
      <span className="staff-feature-mark"><Activity size={29} aria-hidden="true" /></span>
    </header>
    <section className="card office-section">
      <h3><LocalText text={role === 'owner' ? "Needs attention" : "Start here"} /></h3>
      <div className="staff-segments">
        {role === 'owner' ? <>
          <Link className="dmt-secondary" href={`/office/payments?overdue=1${branchParam}`}><LocalText text="Overdue instalments" /> · {data?.summary.overduePayments ?? '—'}</Link>
          <Link className="dmt-secondary" href={`/staff/vehicles?out=1${branchParam}#active-handovers`}><LocalText text="Vehicles out" /> · {data?.summary.vehiclesOut ?? '—'}</Link>
          <Link className="dmt-secondary" href={`/staff/tracking?status=stale${branchParam}`}><LocalText text="Trackers needing attention" /> · {gpsAttention?.branch === branch ? gpsAttention.count ?? '—' : '—'}</Link>
        </> : role === 'front_desk' ? <>
          <form action="/office/payments" className="gps-controls">
            <label className="office-field"><span><LocalText text="Find a student" /></span><input name="search" type="search" maxLength={160} /></label>
            <button className="button-primary"><LocalText text="Search" /></button>
          </form>
          <Link className="dmt-secondary" href="/office/registration?new"><LocalText text="Register student" /></Link>
          <Link className="dmt-secondary" href="/office/payments"><LocalText text="Take payment" /></Link>
          <Link className="dmt-secondary" href="/staff/vehicles#scan-employee-id"><LocalText text="Scan employee ID" /></Link>
        </> : role === 'instructor' ? <>
          <Link className="button-primary" href={`/staff/training?today=1${branchParam}#practical-sessions`}><LocalText text="Lessons today" /></Link>
          <Link className="dmt-secondary" href="/staff/vehicles"><LocalText text="Vehicle checkout" /></Link>
        </> : <>
          <form action="/office/payments" className="gps-controls">
            {branch && <input type="hidden" name="branch" value={branch} />}
            <label className="office-field"><span><LocalText text="Find a student" /></span><input name="search" type="search" maxLength={160} /></label>
            <button className="button-primary"><LocalText text="Search" /></button>
          </form>
          <Link className="button-primary" href={`/office/registration?new${branchParam}`}><LocalText text="Register student" /></Link>
          <Link className="dmt-secondary" href={`/office/payments?${branch ? `branch=${branch}` : ''}`}><LocalText text="Take payment" /></Link>
          <Link className="dmt-secondary" href={`/staff/vehicles?${branch ? `branch=${branch}` : ''}#scan-employee-id`}><LocalText text="Scan employee ID" /></Link>
          {[
          ['missing', 'Missing documents'], ['arrange', 'Exams to arrange'],
          ['results', 'Results to enter'], ['ready', 'Licences ready'],
        ].map(([queue,label]) => <Link key={queue} className="dmt-secondary" href={`/office/registration?queue=${queue}${branchParam}`}>
          <LocalText text={label} />
        </Link>)}
        </>}
      </div>
    </section>
    {role==='owner' && data?.storage && <section className="card office-section">
      <h3><LocalText text="System storage" /></h3>
      {data.storage.usedBytes===null ? <p><LocalText text="Storage measurement unavailable." /></p> : <>
        <p>{(data.storage.usedBytes/1e9).toFixed(2)} / 50 GB</p>
        <progress aria-label={translateInterface('System storage')} value={Math.min(data.storage.usedBytes,data.storage.limitBytes)} max={data.storage.limitBytes}/>
        {data.storage.usedBytes>=data.storage.limitBytes*0.9 && <p role="alert"><LocalText text="Storage is near the 50 GB limit. Contact your system administrator to increase capacity." /></p>}
      </>}
    </section>}
    <div className="staff-insights-filters">
      {frontDesk ? branches[0] && <AssignedBranch name={branches[0].name} /> : <label className="office-field"><span><LocalText text={"Branch"} /></span><select value={branch} onChange={(event) => { setBranch(event.target.value); setSelected(undefined); }}>
        <option value="">{translateInterface(role === 'owner' || role === 'main_office' ? 'All branches' : 'All assigned branches')}</option>{branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>}
      <div className="staff-segments" role="group" aria-label={translateInterface("Reporting period")}>
        {([7, 30, 90, 'all'] as const).map((amount) => <button key={amount} type="button" aria-pressed={days === amount} onClick={() => { setDays(amount); setSelected(undefined); }}>{amount === 'all' ? translateInterface('All time') : translateInterface('{days} days').replace('{days}', String(amount))}</button>)}
      </div>
    </div>
    {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
    {!data && !error && <p role="status"><LocalText text={"Loading branch activity…"} /></p>}
    {data && <>
      <div className="staff-insights-kpis">
        {metrics.map(({ label, value, note, icon: Icon, href }) => <Link className="staff-kpi" key={label}
          href={branch && (href.startsWith('/staff/training') || href === '/office/registration') ? `${href}?branch=${encodeURIComponent(branch)}` : href}>
          <span className="tile-icon purple"><Icon size={20} aria-hidden="true" /></span>
          <strong>{value}</strong><span>{translateInterface(label)}</span>{note && <small>{translateInterface(note)}</small>}
          <ArrowRight className="staff-kpi-arrow" size={16} aria-hidden="true" />
        </Link>)}
      </div>
      <div className="staff-insights-charts" data-single={frontDesk}>
        <section className="staff-chart" aria-label={translateInterface("Activity trend")}>
          <h3><LocalText text={"Activity over time"} /></h3>
          {role !== 'instructor' && <div className="staff-segments" role="group" aria-label={translateInterface("Activity metric")}>
            <button type="button" aria-pressed={metric === 'registrations'} onClick={() => { setMetric('registrations'); setSelected(undefined); }}><LocalText text={"Registrations"} /></button>
            <button type="button" aria-pressed={metric === 'recorded'} onClick={() => { setMetric('recorded'); setSelected(undefined); }}><LocalText text="Records added" /></button>
            <button type="button" aria-pressed={metric === 'completed'} onClick={() => { setMetric('completed'); setSelected(undefined); }}><LocalText text={"Completed lessons"} /></button>
          </div>}
          <p className="staff-chart-label" aria-live="polite">{selection ? `${selection.range} · ${selection.value}` : `${translateInterface(metricLabels[metric])} · ${total(metric)}`}</p>
          <p className="staff-chart-label">{metric === 'registrations' ? translateInterface('Based on actual registration dates') : metric === 'recorded' ? translateInterface('Based on when records were entered into the system') : translateInterface('Based on lesson completion dates')}</p>
          {total(metric) === 0 ? <div className="staff-chart-empty">
            <p><LocalText text="No activity in this date range." /></p>
            {days !== 'all' && <button className="dmt-secondary" type="button" onClick={() => { setDays('all'); setSelected(undefined); }}><LocalText text="View all time" /></button>}
          </div> : <div className="staff-chart-bars" role="group" aria-label={translateInterface("Select a chart period")}>
            {periods.map(({ value, label, range }, index) => <button key={range} type="button" aria-pressed={selected === index}
              aria-label={`${range}: ${value}`} onClick={() => setSelected(index)}>
              <span style={{ height: `${value / max * 100}%` }} /><strong>{value}</strong><small>{label}</small>
            </button>)}
          </div>}
        </section>
        {!frontDesk && <section className="staff-chart">
          <h3><Building2 size={19} aria-hidden="true" /> <LocalText text={"By branch"} /></h3>
          <p className="staff-chart-label">{translateInterface(metricLabels[metric])} · {translateInterface(periodNote)}</p>
          {!branchTotals.length && <p><LocalText text={"No branches assigned."} /></p>}
          {branchTotals.map(({ id, name, value }) => <button key={id} className="staff-branch-bar" type="button"
            aria-pressed={branch === id} onClick={() => { setBranch(branch === id ? '' : id); setSelected(undefined); }}>
            <span><strong>{name}</strong><strong>{value}</strong></span>
            <progress value={value} max={branchMax} aria-label={`${name}: ${value}`} />
          </button>)}
          {branch && <button className="dmt-secondary" type="button" onClick={() => { setBranch(''); setSelected(undefined); }}><LocalText text={"Show all branches"} /></button>}
        </section>}
      </div>
    </>}
  </section>;
}
