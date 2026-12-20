'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { LocalText, useLocale } from '../localization/locale';
import { formatMetric, formatTime } from './data';

export type FleetActivity = {
  linked: number; registered: number; from: string; to: string;
  items: { id: string; plate: string; branch: string; state: string; offline: boolean;
    distanceMeters: number | null; engineMilliseconds: number | null; tripCount: number | null; stopCount: number | null }[];
};
const measures = [
  { label: 'Distance', key: 'distanceMeters', factor: 1000, unit: 'km' },
  { label: 'Engine time', key: 'engineMilliseconds', factor: 3600000, unit: 'h' },
  { label: 'Trips', key: 'tripCount', factor: 1, unit: '' },
  { label: 'Stops', key: 'stopCount', factor: 1, unit: '' },
] as const;

export function FleetAnalytics({ activity }: { activity: FleetActivity }) {
  const { t } = useLocale();
  const [selected, setSelected] = useState(0);
  const metric = measures[selected];
  const rows = activity.items.flatMap((item) => {
    const value = item[metric.key];
    return value == null ? [] : [{ ...item, value: value / metric.factor }];
  }).sort((a,b) => b.value-a.value);
  const max = Math.max(1,...rows.map(({ value }) => value));
  const reporting = activity.items.filter(({ state }) => state === 'ready').length;
  return <section className="gps-analytics">
    <h3><LocalText text="Activity summary" /></h3>
    <p>{formatTime(activity.from)} – {formatTime(activity.to)}</p>
    <p>{reporting} / {activity.items.length} <LocalText text="vehicles returned activity" /> · {activity.linked} <LocalText text="linked vehicles" /></p>
    <dl className="gps-facts">
      {measures.map(({ key,label,factor,unit }) => {
        const values = activity.items.flatMap((item) => {
          const value = item[key];
          return value == null ? [] : [value / factor];
        });
        return <div key={key}><dt>{t(label)}</dt><dd>{formatMetric(values.length ? values.reduce((a,b) => a+b,0) : null,unit)}</dd></div>;
      })}
    </dl>
    <p className="gps-chart-note"><LocalText text="Totals include available readings only. Missing readings are excluded." /></p>
    <div className="staff-segments" role="group" aria-label={t('Activity metric')}>
      {measures.map(({ key,label },index) => <button type="button" key={key} aria-pressed={selected === index}
        onClick={() => setSelected(index)}>{t(label)}</button>)}
    </div>
    {rows.length ? <ul className="gps-chart" aria-label={t(metric.label)}>
      {rows.map((item) => <li key={item.id}>
        <span>{item.plate}<small>{t(item.branch)}</small></span>
        <meter min={0} max={max} value={Math.max(0,item.value)} aria-label={item.plate + ' · ' + t(metric.label)} />
        <strong>{formatMetric(item.value,metric.unit)}</strong>
      </li>)}
    </ul> : <p><LocalText text="No readings for this metric." /></p>}
  </section>;
}

type AuditEntry = { id: string; plate: string | null; actor: string; action: string; at: string;
  details: { enabled?:boolean; previousTracker?:string|null; tracker?:string|null; before?:Record<string,unknown>; after?:Record<string,unknown> } | null };
type AuditPage = { items: AuditEntry[]; nextBefore: string | null };
const actions: Record<string,string> = {
  'fleet.vehicle_imported':'Vehicle imported',
  'fleet.gps_schedule_changed':'GPS report schedule changed',
  'fleet.vehicle_registered':'Vehicle registered',
  'fleet.vehicle_details_updated':'Vehicle details edited',
  'fleet.vehicle_deleted':'Vehicle deleted',
  'fleet.gps_mapping_changed':'Tracker assignment changed',
};
const auditedFields = [
  ['plate','Registration plate'],['make','Make'],['model','Model'],['vehicleClass','Vehicle class'],
  ['fuelType','Fuel type'],['startingOdometer','Opening odometer (km)'],['branch','Branch ID'],
] as const;

export function FleetAudit() {
  const { t } = useLocale();
  const [data,setData] = useState<AuditPage>();
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const endpoint = '/staff/gps/audit';
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<AuditPage>(endpoint,undefined,controller.signal).then(setData).catch((failure:Error) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  },[]);
  async function older(before:string) {
    setBusy(true); setError('');
    try {
      const next = await apiRequest<AuditPage>(endpoint + '?' + new URLSearchParams({ before }));
      setData((current) => ({ items:[...(current?.items ?? []),...next.items],nextBefore:next.nextBefore }));
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'The request could not be completed.'); }
    finally { setBusy(false); }
  }
  return <section className="card office-section gps-section">
    <h2><LocalText text="Fleet audit" /></h2>
    {error && <p role="alert" className="staff-error">{t(error)}</p>}
    {!data && !error && <p role="status"><LocalText text="Loading audit history…" /></p>}
    {data?.items.length === 0 && <p><LocalText text="No audit entries." /></p>}
    <ol className="gps-activity">{data?.items.map((entry) => {
      const changes = auditedFields.filter(([field]) => entry.details?.before?.[field] !== entry.details?.after?.[field]);
      return <li key={entry.id}>
        <strong>{t(actions[entry.action] ?? entry.action)} · {entry.plate ?? '—'}</strong>
        <p>{entry.actor} · {formatTime(entry.at,true)}</p>
        {entry.details?.enabled !== undefined && <p><LocalText text={entry.details.enabled ? 'Enabled' : 'Disabled'} /></p>}
        {entry.details && 'tracker' in entry.details &&
          <p><LocalText text="Tracker ID" /> · {entry.details.previousTracker ?? '—'} → {entry.details.tracker ?? '—'}</p>}
        {changes.length > 0 && <dl className="gps-facts">{changes.map(([field,label]) => <div key={field}>
          <dt>{t(label)}</dt><dd>{String(entry.details?.before?.[field] ?? '—')} → {String(entry.details?.after?.[field] ?? '—')}</dd>
        </div>)}</dl>}
        {!entry.details && <small><LocalText text="Earlier entry. Field details are unavailable." /></small>}
      </li>;
    })}</ol>
    {data?.nextBefore && <button className="dmt-secondary" type="button" disabled={busy}
      onClick={() => { if (data.nextBefore) void older(data.nextBefore); }}><LocalText text="Load more" /></button>}
  </section>;
}

type TrendDay = { date:string; distanceMeters:number|null; engineMilliseconds:number|null; reported:number; eligible:number; unavailable:number };
type TrendReport = { items:TrendDay[] };
type Schedule = { enabled:boolean; items:{ day:string; summary:TrendDay }[] };
const gps = '/staff/gps';
const dayLength = 86_400_000;

function DailyChart({ items }: { items:TrendDay[] }) {
  const { t } = useLocale();
  const [metric,setMetric] = useState<'distanceMeters'|'engineMilliseconds'>('distanceMeters');
  const unit = metric === 'distanceMeters' ? 'km' : 'h';
  const divisor = metric === 'distanceMeters' ? 1000 : 3_600_000;
  const max = Math.max(1,...items.map((item) => (item[metric] ?? 0)/divisor));
  return <>
    <div className="staff-segments" role="group" aria-label={t('Activity metric')}>
      <button type="button" aria-pressed={metric==='distanceMeters'} onClick={() => setMetric('distanceMeters')}><LocalText text="Distance" /></button>
      <button type="button" aria-pressed={metric==='engineMilliseconds'} onClick={() => setMetric('engineMilliseconds')}><LocalText text="Engine time" /></button>
    </div>
    <ul className="gps-chart">{items.map((item) => {
      const value = item[metric];
      return <li key={item.date}><span>{item.date}<small>{item.reported}/{item.eligible} <LocalText text="vehicles reported" /></small></span>
        {value == null ? <small><LocalText text="No readings for this metric." /></small> :
          <meter min={0} max={max} value={value/divisor} aria-label={item.date + ' · ' + unit} />}
        <strong>{formatMetric(value == null ? null : value/divisor,unit)}</strong>
        {item.unavailable > 0 && <small><LocalText text="Report unavailable" /> · {item.unavailable}</small>}
      </li>;
    })}</ul>
  </>;
}

export function ExtendedFleetInsights({ branch }: { branch:string }) {
  const { t } = useLocale();
  const [days,setDays] = useState('7');
  const [trend,setTrend] = useState<TrendReport>();
  const [schedule,setSchedule] = useState<Schedule>();
  const [trendBusy,setTrendBusy] = useState(false);
  const [scheduleBusy,setScheduleBusy] = useState(false);
  const [trendError,setTrendError] = useState('');
  const [scheduleError,setScheduleError] = useState('');
  const [revision,setRevision] = useState(0);

  useEffect(() => {
    if (branch) return;
    const controller = new AbortController();
    const load = () => {
      void apiRequest<Schedule>(`${gps}/scheduled-reports`,undefined,controller.signal).then(setSchedule)
        .catch((failure:Error) => { if (!controller.signal.aborted) setScheduleError(failure.message); });
    };
    load();
    const timer = window.setInterval(load,30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  },[branch,revision]);

  async function loadTrend() {
    setTrendBusy(true); setTrendError('');
    const offset = 330*60_000;
    const midnight = Math.floor((Date.now()+offset)/dayLength)*dayLength-offset;
    const end = Date.now();
    const query = new URLSearchParams({ from:new Date(midnight-(Number(days)-1)*dayLength).toISOString(),
      to:new Date(end).toISOString(),...(branch && { branch }) });
    try { setTrend(await apiRequest<TrendReport>(`${gps}/trend?${query}`)); }
    catch (failure) { setTrendError(failure instanceof Error ? failure.message : 'Report unavailable'); }
    finally { setTrendBusy(false); }
  }

  async function toggle(enabled:boolean) {
    setScheduleBusy(true); setScheduleError('');
    try {
      await apiRequest(`${gps}/scheduled-reports`,{ body:{ enabled } });
      setRevision((value) => value+1);
    } catch (failure) { setScheduleError(failure instanceof Error ? failure.message : 'The change could not be saved.'); }
    finally { setScheduleBusy(false); }
  }

  return <>
    <section className="card office-section gps-section">
      <h2><LocalText text="Fleet trends" /></h2>
      <form className="gps-controls" onSubmit={(event) => { event.preventDefault(); void loadTrend(); }}>
        <label className="office-field"><span><LocalText text="Reporting period" /></span>
          <select value={days} onChange={(event) => setDays(event.target.value)}>
            <option value="7"><LocalText text="Last 7 days" /></option>
            <option value="3"><LocalText text="Last 3 days" /></option>
          </select>
        </label>
        <button className="button-primary" disabled={trendBusy}><LocalText text="Load trend" /></button>
      </form>
      {trendError && <p role="alert" className="staff-error">{t(trendError)}</p>}
      {trend && <DailyChart items={trend.items} />}
    </section>
    {!branch && <section className="card office-section gps-section">
      <h2><LocalText text="Scheduled fleet reports" /></h2>
      <p><LocalText text="When enabled, the previous day’s report is delivered here using Sri Lanka time." /></p>
      {scheduleError && <p role="alert" className="staff-error">{t(scheduleError)}</p>}
      {!schedule && !scheduleError && <p role="status"><LocalText text="Loading reports…" /></p>}
      {schedule && <>
        <button type="button" className="dmt-secondary" disabled={scheduleBusy} aria-pressed={schedule.enabled}
          onClick={() => void toggle(!schedule.enabled)}><LocalText text={schedule.enabled ? 'Pause daily reports' : 'Enable daily reports'} /></button>
        {schedule.items.length === 0 ? <p><LocalText text="No scheduled reports yet." /></p> :
          <DailyChart items={[...schedule.items].reverse().map(({ summary }) => summary)} />}
      </>}
    </section>}
  </>;
}


export function TrackerCapabilities({ id }: { id:string }) {
  const { t } = useLocale();
  const [result,setResult] = useState<{ commands:string[]|null; camera:string }>();
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);

  async function load() {
    setBusy(true);
    setError('');
    try { setResult(await apiRequest<{ commands:string[]|null; camera:string }>(`${gps}/trackers/${id}/capabilities`)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Report unavailable'); }
    finally { setBusy(false); }
  }

  return <div>
    <button className="dmt-secondary" type="button" disabled={busy} onClick={() => void load()}><LocalText text="Check tracker capabilities" /></button>
    {error && <p role="alert">{t(error)}</p>}
    {result && <>
      <p><LocalText text="Provider command types" /> · {result.commands?.join(', ') || '—'}</p>
      <p><LocalText text={result.camera === 'empty' ? 'Camera channel has no video segments' :
        result.camera === 'segments' ? 'Camera segments detected' : 'Camera channel unavailable'} /></p>
    </>}
  </div>;
}
