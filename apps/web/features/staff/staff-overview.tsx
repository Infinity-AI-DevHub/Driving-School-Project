'use client';

import { Activity, ArrowRight, Building2, CalendarDays, CarFront, ClipboardCheck, KeyRound, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import type { StaffRole } from '../office/operations-shell';
import './staff-overview.css';

type Branch = { id: string; name: string };
type Metric = 'registrations' | 'completed';
type ActivityRow = { branch: string; day: string; metric: Metric; count: number };
type Overview = {
  first: string; today: string; days: number; activity: ActivityRow[];
  summary: {
    bookingsToday: number; inProgress: number; upcoming: number; handoversWaiting: number; vehiclesOut: number;
    vehicles: number; cardsPending: number; writtenScheduled: number; practicalScheduled: number;
  };
};
const heading = {
  owner: 'School performance',
  front_desk: 'Branch activity',
  main_office: 'Exams and training',
  instructor: 'Your training activity',
};
const dayLabel = new Intl.DateTimeFormat('en-LK', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayMs = 86_400_000;
const formatDay = (time: number) => dayLabel.format(new Date(time));

function chartPeriods(overview: Overview, metric: Metric) {
  const size = overview.days <= 7 ? 1 : overview.days <= 30 ? 5 : 15;
  const start = Date.parse(overview.first);
  return Array.from({ length: Math.ceil(overview.days / size) }, (_, index) => {
    const from = start + index * size * dayMs;
    const to = Math.min(Date.parse(overview.today), from + (size - 1) * dayMs);
    const value = overview.activity.reduce((sum, row) => {
      const day = Date.parse(row.day);
      return row.metric === metric && day >= from && day <= to ? sum + Number(row.count) : sum;
    }, 0);
    return { value, label: formatDay(from), range: from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}` };
  });
}

export function StaffOverview({ role, name, branches }: { role: StaffRole; name: string; branches: Branch[] }) {
  const [branch, setBranch] = useState('');
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState<Metric>(role === 'instructor' ? 'completed' : 'registrations');
  const [selected, setSelected] = useState<number>();
  const [request, setRequest] = useState<{ key: string; data?: Overview; error?: string }>();
  const query = new URLSearchParams({ days: String(days), ...(branch && { branch }) }).toString();
  const data = request?.key === query ? request.data : undefined;
  const error = request?.key === query ? request.error : undefined;

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<Overview>(`/staff/overview?${query}`, undefined, controller.signal).then((data) => {
      if (!controller.signal.aborted) setRequest({ key: query, data });
    }).catch((error: Error) => { if (!controller.signal.aborted) setRequest({ key: query, error: error.message }); });
    return () => controller.abort();
  }, [query]);

  const total = (type: Metric) => data?.activity.reduce((sum, row) => row.metric === type ? sum + Number(row.count) : sum, 0) ?? 0;
  const practical = [
    { label: 'Lessons today', value: data?.summary.bookingsToday, icon: CalendarDays, href: '/staff/training' },
    { label: 'Lessons in progress', value: data?.summary.inProgress, icon: Activity, href: '/staff/training' },
    { label: 'Upcoming lessons', value: data?.summary.upcoming, note: 'Next 7 days', icon: CalendarDays, href: '/staff/training' },
    { label: 'Vehicles out', value: data?.summary.vehiclesOut, icon: CarFront, href: '/staff/vehicles' },
  ];
  const metrics = role === 'owner' ? [
    { label: 'New registrations', value: data && total('registrations'), note: `Last ${days} days`, icon: UsersRound, href: '/office/registration' },
    { label: 'Lessons completed', value: data && total('completed'), note: `Last ${days} days`, icon: ClipboardCheck, href: '/staff/training' },
    { label: 'Upcoming lessons', value: data?.summary.upcoming, note: 'Next 7 days', icon: CalendarDays, href: '/staff/training' },
    { label: 'Vehicles out', value: data?.summary.vehiclesOut, note: data ? `Of ${data.summary.vehicles} branch vehicles` : undefined, icon: CarFront, href: '/staff/vehicles' },
  ] : role === 'front_desk' ? [
    { label: 'New registrations', value: data && total('registrations'), note: `Last ${days} days`, icon: UsersRound, href: '/office/registration' },
    { label: 'Cards to issue', value: data?.summary.cardsPending, icon: ClipboardCheck, href: '/office/registration' },
    { label: 'Keys awaiting release', value: data?.summary.handoversWaiting, icon: KeyRound, href: '/staff/vehicles' },
    practical[3],
  ] : role === 'main_office' ? [
    { label: 'Written exams', value: data?.summary.writtenScheduled, note: 'Next 7 calendar days', icon: CalendarDays, href: '/office/registration' },
    { label: 'Practical exams', value: data?.summary.practicalScheduled, note: 'Next 7 calendar days', icon: ClipboardCheck, href: '/office/registration' },
    { label: 'New registrations', value: data && total('registrations'), note: `Last ${days} days`, icon: UsersRound, href: '/office/registration' },
    practical[2],
  ] : practical;
  const periods = data ? chartPeriods(data, metric) : [];
  const max = Math.max(1, ...periods.map(({ value }) => value));
  const selection = selected === undefined ? undefined : periods[selected];
  const branchTotals = branches.filter(({ id }) => !branch || id === branch).map((item) => ({
    ...item, value: data?.activity.reduce((sum, row) => row.branch === item.id && row.metric === metric ? sum + Number(row.count) : sum, 0) ?? 0,
  })).sort((a, b) => b.value - a.value);
  const branchMax = Math.max(1, ...branchTotals.map(({ value }) => value));

  return <section className="staff-insights" aria-label={heading[role]}>
    <header className="staff-feature-banner staff-insights-hero">
      <div><span>{name}</span><h2>{heading[role]}</h2>
        <p>{role === 'owner' ? 'Monitor enrolment, lessons and fleet activity across your branches.' : 'See what needs your attention and open the relevant workspace.'}</p></div>
      <span className="staff-feature-mark"><Activity size={29} aria-hidden="true" /></span>
    </header>
    <div className="staff-insights-filters">
      <label className="office-field"><span>Branch</span><select value={branch} onChange={(event) => { setBranch(event.target.value); setSelected(undefined); }}>
        <option value="">{role === 'owner' ? 'All branches' : 'All assigned branches'}</option>{branches.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <div className="staff-segments" role="group" aria-label="Reporting period">
        {[7, 30, 90].map((amount) => <button key={amount} type="button" aria-pressed={days === amount} onClick={() => { setDays(amount); setSelected(undefined); }}>{amount} days</button>)}
      </div>
    </div>
    {error && <p className="staff-error" role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading branch activity…</p>}
    {data && <>
      <div className="staff-insights-kpis">
        {metrics.map(({ label, value, note, icon: Icon, href }) => <Link className="staff-kpi" key={label}
          href={branch && href.startsWith('/staff/training') ? `${href}?branch=${branch}` : href}>
          <span className="tile-icon purple"><Icon size={20} aria-hidden="true" /></span>
          <strong>{value}</strong><span>{label}</span>{note && <small>{note}</small>}
          <ArrowRight className="staff-kpi-arrow" size={16} aria-hidden="true" />
        </Link>)}
      </div>
      <div className="staff-insights-charts">
        <section className="staff-chart" aria-label="Activity trend">
          <h3>Activity over time</h3>
          {role !== 'instructor' && <div className="staff-segments" role="group" aria-label="Activity metric">
            <button type="button" aria-pressed={metric === 'registrations'} onClick={() => { setMetric('registrations'); setSelected(undefined); }}>Registrations</button>
            <button type="button" aria-pressed={metric === 'completed'} onClick={() => { setMetric('completed'); setSelected(undefined); }}>Completed lessons</button>
          </div>}
          <p className="staff-chart-label" aria-live="polite">{selection ? `${selection.range} · ${selection.value}` : `${total(metric)} ${metric === 'registrations' ? 'registrations' : 'completed lessons'} in this period`}</p>
          <div className="staff-chart-bars" role="group" aria-label="Select a chart period">
            {periods.map(({ value, label, range }, index) => <button key={range} type="button" aria-pressed={selected === index}
              aria-label={`${range}: ${value}`} onClick={() => setSelected(index)}>
              <span style={{ height: `${value / max * 100}%` }} /><small>{label}</small>
            </button>)}
          </div>
        </section>
        <section className="staff-chart">
          <h3><Building2 size={19} aria-hidden="true" /> By branch</h3>
          {!branchTotals.length && <p>No branches assigned.</p>}
          {branchTotals.map(({ id, name, value }) => <button key={id} className="staff-branch-bar" type="button"
            aria-pressed={branch === id} onClick={() => { setBranch(branch === id ? '' : id); setSelected(undefined); }}>
            <span><strong>{name}</strong><strong>{value}</strong></span>
            <progress value={value} max={branchMax} aria-label={`${name}: ${value}`} />
          </button>)}
          {branch && <button className="dmt-secondary" type="button" onClick={() => { setBranch(''); setSelected(undefined); }}>Show all branches</button>}
        </section>
      </div>
    </>}
  </section>;
}
