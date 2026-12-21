'use client';

import { LocalText, useLocale } from '../localization/locale';

import Link from 'next/link';
import { CarFront, Clock3, MapPin, Radio, Route } from 'lucide-react';
import { useCallback,useEffect,useMemo,useState,type FormEvent } from 'react';
import { ApiError, apiRequest } from '../../lib/api';
import { FleetForm } from '../fleet/fleet-forms';
import { VehicleBranchSelection } from '../fleet/vehicle-branch-selection';
import { AssignedBranch, OperationsShell, type WorkspaceAccount } from '../office/operations-shell';
import { formatMetric,formatTime,mapHistory,type Report,type Vehicle,type Zone } from './data';
import { LessonTelemetry,PositionFacts,TelemetryReport } from './report';
import { ExtendedFleetInsights, FleetAnalytics, FleetAudit, TrackerCapabilities, type FleetActivity } from './insights';
import { TrackingMap } from './tracking-map';
import './tracking.css';

type Branch = { id: string; name: string };
type UnlinkedTracker = Pick<Vehicle, 'id' | 'deviceStatus' | 'stale' | 'position' | 'currentIgnition'> & { name: string; lastContact?: string | null };
type Fleet = { diagnostics?: { connectionIssue:'credentials'|'connection'|null; snapshotFailed:boolean; storageFailed:boolean }; state:'disabled'|'connected'|'connecting'; vehicles:Vehicle[]; unlinkedTrackers?: UnlinkedTracker[]; lastLiveUpdate?: string | null };
type Lesson = { id:string; plate:string; branchName:string; classCode:string; instructor:string; student:string; started:string; ended:string };
type Page = { items:Lesson[]; nextBefore:string|null };
type Tracker = { id:string; name?:string; model?:string|null; status?:string; disabled?:boolean; linkedPlate:string|null };
const base = '/staff/gps';
const colombo = (date: Date) => new Date(date.getTime()+330*60_000).toISOString().slice(0,16);

export function TrackingWorkspace() {
  const { t: translateInterface } = useLocale();
  const [account,setAccount] = useState<WorkspaceAccount>();
  const [branches,setBranches] = useState<Branch[]>([]);
  const [branch,setBranch] = useState('');
  const [section,setSection] = useState<'fleet'|'lessons'|'insights'|'audit'>('fleet');
  const [error,setError] = useState('');
  const [zones, setZones] = useState<Zone[]>([]);
  const [zoneError, setZoneError] = useState(false);
  useEffect(() => {
    if (account?.role !== 'owner') return;
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    async function loadZones() {
      try {
        const result = await apiRequest<Zone[]>(`${base}/zones`,undefined,controller.signal);
        if (!controller.signal.aborted) {
          setZones(result);
          setZoneError(false);
        }
      } catch (failure) {
        if (controller.signal.aborted) return;
        setZoneError(true);
        if (!(failure instanceof ApiError) || failure.status >= 500 || failure.status === 429) {
          retry = setTimeout(() => void loadZones(), 15_000);
        }
      }
    }
    void loadZones();
    return () => { controller.abort(); clearTimeout(retry); };
  }, [account?.role]);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([apiRequest<WorkspaceAccount>('/staff/me',undefined,controller.signal),apiRequest<Branch[]>('/staff/branches',undefined,controller.signal)])
      .then(([user,items]) => {
        setAccount(user); setBranches(items);
        if (user.role==='front_desk') setBranch(items[0]?.id ?? '');
        else {
          const requested = new URLSearchParams(window.location.search).get('branch');
          setBranch(items.find(({ id }) => id === requested)?.id ?? '');
        }
        if (user.role==='instructor') setSection('lessons');
      }).catch((failure:Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);
  return <OperationsShell account={account} loading={!account && !error} title={translateInterface("GPS tracking")} description="See vehicle positions, review routes and open completed lesson reports."
    tools={account?.role==='front_desk' ? branches[0] && <AssignedBranch name={branches[0].name} /> :
      account && branches.length>0 && <label className="office-field"><span><LocalText text={"Branch"} /></span><select value={branch} onChange={(event) => setBranch(event.target.value)}>
        <option value="">{translateInterface(account.role==='owner'?'All branches':'Assigned branches')}</option>
        {branches.map(({ id,name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>}>
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    {!account && !error && <p role="status"><LocalText text={"Opening GPS tracking…"} /></p>}
    {account?.role==='owner' && <div className="staff-segments gps-tabs" role="group" aria-label={translateInterface("GPS workspace")}>
      <button type="button" aria-pressed={section==='fleet'} onClick={() => setSection('fleet')}><LocalText text={"Live fleet"} /></button>
      <button type="button" aria-pressed={section==='insights'} onClick={() => setSection('insights')}><LocalText text="Fleet insights" /></button>
      <button type="button" aria-pressed={section==='audit'} onClick={() => setSection('audit')}><LocalText text="Fleet audit" /></button>
      <button type="button" aria-pressed={section==='lessons'} onClick={() => setSection('lessons')}><LocalText text={"Lesson archive"} /></button>
    </div>}
    {account && (section==='audit' && account.role==='owner' ? <FleetAudit /> : section==='insights' && account.role==='owner' ? <FleetInsights key={branch} branch={branch} /> : section==='fleet' && account.role!=='instructor' ? <FleetView key={branch} branch={branch} branches={branches} zones={zones} zoneError={zoneError} owner={account.role==='owner'} /> :
      <LessonArchive key={branch} branch={branch} />)}
  </OperationsShell>;
}

function insideZone(position: Vehicle['position'], zone: Zone | undefined) {
  if (!zone) return true;
  if (!position || !zone.boundary) return false;
  let inside = false;
  for (let index = 1; index < zone.boundary.length; index++) {
    const [x1,y1] = zone.boundary[index-1], [x2,y2] = zone.boundary[index];
    if ((y1 > position.lat) !== (y2 > position.lat) &&
        position.lng < (x2-x1)*(position.lat-y1)/(y2-y1)+x1) inside = !inside;
  }
  return inside;
}

function FleetView({ branch,branches,owner,zones,zoneError }: { branch:string; branches:Branch[]; owner:boolean; zones:Zone[]; zoneError:boolean }) {
  const { t: translateInterface } = useLocale();
  const [fleet,setFleet] = useState<Fleet>();
  const [error,setError] = useState('');
  const [selected,setSelected] = useState('');
  const [historyHours, setHistoryHours] = useState(24);
  const [eventType, setEventType] = useState('');
  const [historyResult, setHistoryResult] = useState<{ key: string; report?: Report; error?: string }>();
  const [selectedZone,setSelectedZone] = useState('');
  const [filter,setFilter] = useState<'all'|'moving'|'stale'>(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('status') === 'stale' ? 'stale' : 'all');
  const [revision,setRevision] = useState(0);
  const [pairing, setPairing] = useState<UnlinkedTracker>();
  const [linkNotice, setLinkNotice] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function load() {
      if (loading || document.visibilityState==='hidden') return;
      loading=true;
      try {
        const result=await apiRequest<Fleet>(`${base}/fleet${branch?`?branch=${branch}`:''}`,undefined,controller.signal);
        if (!controller.signal.aborted) { setFleet(result); setError(''); }
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof ApiError && failure.status < 500 && failure.status !== 429
          ? failure.message : 'Vehicle positions could not be refreshed. Retrying automatically.');
      } finally { loading=false; }
    }
    void load();
    const timer = window.setInterval(() => void load(),8000);
    const refreshOnReturn = () => { void load(); };
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => {
      controller.abort(); window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshOnReturn);
    };
  }, [branch,revision]);

  const vehicles = fleet?.vehicles ?? [];
  const zone = zones.find(({ id }) => id === selectedZone);
  const unlinked = fleet?.unlinkedTrackers ?? [];
  const visibleTrackers = unlinked.filter((tracker) => insideZone(tracker.position,zone) && (filter === 'all' ||
    (filter === 'moving' ? !tracker.stale && tracker.deviceStatus === 'online' && (tracker.position?.speed ?? 0) > 0 :
      tracker.stale || tracker.deviceStatus === 'offline' || !tracker.position)));
  const trackerPins = visibleTrackers.map((tracker) => ({ ...tracker, id: `tracker:${tracker.id}`, plate: tracker.name }));
  const selectedTracker = unlinked.find(({ id }) => `tracker:${id}` === selected);
  const current = vehicles.find((item) => item.id===selected);
  const visible = vehicles.filter((item) => insideZone(item.position,zone) && (filter==='all' ||
    (filter==='moving' ? !item.stale && item.deviceStatus === 'online' && (item.position?.speed ?? 0)>0 : item.linked && (item.stale || item.deviceStatus==='offline' || !item.position))));
  const selection = [...visible, ...trackerPins];
  const focusedVehicle = current ?? (selectedTracker && { ...selectedTracker, id: selected, plate: selectedTracker.name });
  const mapVehicles = selected && focusedVehicle ? [focusedVehicle] : selection;
  const vehicleOptions = focusedVehicle && !selection.some(({ id }) => id === selected) ?
    [...selection, focusedVehicle] : selection;
  const historyPath = current?.linked ? `${base}/vehicles/${current.id}` :
    owner && selectedTracker ? `${base}/trackers/${selectedTracker.id}` : '';
  const historyKey = historyPath ? `${historyPath}:${historyHours}` : '';
  const result = historyResult?.key === historyKey ? historyResult : undefined;
  const stopLabel = translateInterface('Stop');
  const history = useMemo(() => mapHistory(result?.report, stopLabel, eventType),
    [result?.report, stopLabel, eventType]);
  const eventTypes = [...new Set(result?.report?.events?.map(({ type }) => type))].sort();
  useEffect(() => {
    if (!historyPath) return;
    const controller = new AbortController();
    const to = new Date();
    const query = new URLSearchParams({ from: new Date(to.getTime() - historyHours * 3600_000).toISOString(), to: to.toISOString() });
    void apiRequest<Report>(`${historyPath}/report?${query}`, undefined, controller.signal)
      .then((report) => { if (!controller.signal.aborted) setHistoryResult({ key: historyKey, report }); })
      .catch((failure: Error) => { if (!controller.signal.aborted) setHistoryResult({ key: historyKey, error: failure.message }); });
    return () => controller.abort();
  }, [historyPath, historyHours, historyKey]);

  function selectVehicle(id: string) {
    setSelected(id);
    setEventType('');
    setHistoryResult(undefined);
  }

  const trackable = [...vehicles, ...unlinked];
  const active = trackable.filter((item) => item.currentIgnition===true).length;
  const stale = [...vehicles.filter((item) => item.linked), ...unlinked]
    .filter((item) => item.stale || item.deviceStatus === 'offline' || !item.position).length;

  return <div className="gps-workspace">
    <section className="gps-dashboard" aria-label={translateInterface("Fleet tracking summary")}>
      <div><CarFront size={19} aria-hidden="true" /><span><LocalText text={"Vehicles"} /></span><strong>{vehicles.length}</strong></div>
      <div><Radio size={19} aria-hidden="true" /><span><LocalText text={"Engine on · recent fix"} /></span><strong>{active}</strong></div>
      <div><Clock3 size={19} aria-hidden="true" /><span><LocalText text={"Stale, offline or awaiting fix"} /></span><strong>{stale}</strong></div>
    </section>
    {owner && fleet && <p role="status" className="gps-service" data-state={fleet.state}>
      {fleet.state==='disabled'?'WegaGPS is awaiting activation. Link tracker IDs now to prepare the fleet.':
        fleet.state==='connecting'?'Live feed is reconnecting. The map shows last known positions.':translateInterface('WegaGPS connected. Positions change when trackers send a valid fix.')}{fleet.lastLiveUpdate && <> · <LocalText text="Last live update" /> {formatTime(fleet.lastLiveUpdate, true)}</>}</p>}
    {owner && fleet?.diagnostics?.connectionIssue === 'credentials' && <p role="alert" className="staff-error"><LocalText text="WegaGPS rejected the live session. Check the API key and account access." /></p>}
    {owner && fleet?.diagnostics?.connectionIssue === 'connection' && <p role="alert" className="staff-error"><LocalText text="The WegaGPS connection was interrupted. The app is trying to reconnect." /></p>}
    {owner && fleet?.diagnostics?.snapshotFailed && <p role="alert" className="staff-error"><LocalText text="WegaGPS could not load the latest saved locations. Some pins may be missing or outdated." /></p>}
    {owner && fleet?.diagnostics?.storageFailed && <p role="alert" className="staff-error"><LocalText text="The app could not save GPS updates. Check database connectivity." /></p>}
    {error && <p role="alert" className="staff-error">{translateInterface(error)}</p>}
    <section className="card office-section gps-section">
      <div className="section-heading"><h2><MapPin size={20} aria-hidden="true" /> <LocalText text={"Live vehicle map"} /></h2>
        <label className="office-field"><span><LocalText text={"Show vehicles"} /></span><select value={filter} onChange={(event) => {
          const value=event.target.value;
          if (value==='all'||value==='moving'||value==='stale') setFilter(value);
          selectVehicle('');
        }}><option value="all"><LocalText text={"All vehicles"} /></option><option value="moving"><LocalText text={"Moving"} /></option><option value="stale"><LocalText text={"Stale or offline"} /></option></select></label>
      </div>
      {owner && zoneError && <p role="status" className="staff-error"><LocalText text="Geofence boundaries could not be refreshed. Vehicle tracking can continue." /></p>}
      {owner && zones.some(({ boundary }) => boundary) && <label className="office-field">
        <span><LocalText text="Geofence" /></span><select value={selectedZone} onChange={(event) => { setSelectedZone(event.target.value); selectVehicle(''); }}>
          <option value=""><LocalText text="All zones" /></option>
          {zones.filter(({ boundary }) => boundary).map(({ id,name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>}
      <div className="gps-legend"><span data-state="on"><LocalText text={"Engine on"} /></span><span data-state="off"><LocalText text={"Engine off"} /></span><span data-state="unknown"><LocalText text={"Ignition unknown"} /></span><span data-state="stale"><LocalText text={"Stale fix"} /></span></div>
      <div className="gps-controls gps-map-filters">
        <label className="office-field"><span><LocalText text="Vehicle" /></span>
          <select value={selected} onChange={(event) => selectVehicle(event.target.value)}>
            <option value=""><LocalText text="All vehicles" /></option>
            {vehicleOptions.map(({ id,plate }) => <option key={id} value={id}>{plate}{id.startsWith('tracker:') ? ` · ${id.slice(8)}` : ''}</option>)}
          </select>
        </label>
        {historyPath && <>
          <label className="office-field"><span><LocalText text="Map history" /></span>
            <select value={historyHours} onChange={(event) => { setHistoryResult(undefined); setEventType(''); setHistoryHours(Number(event.target.value)); }}>
              <option value={24}>{translateInterface('Last 24 hours')}</option>
              <option value={72}>{translateInterface('Past 72 hours')}</option>
              <option value={168}>{translateInterface('Past 168 hours')}</option>
            </select>
          </label>
          <label className="office-field"><span><LocalText text="Event type" /></span>
            <select value={eventType} onChange={(event) => setEventType(event.target.value)}>
              <option value=""><LocalText text="All events" /></option>
              {eventTypes.map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
        </>}
      </div>
      {historyPath && <div className="gps-legend" aria-live="polite">
        <span data-state="stop"><LocalText text="Stop" /> · {history.filter(({ kind }) => kind === 'stop').length}</span>
        <span data-state="event"><LocalText text="Events" /> · {history.filter(({ kind }) => kind === 'event').length}</span>
        {!result && <small><LocalText text="Loading GPS report…" /></small>}
        {result?.error && <small role="alert">{translateInterface(owner ? result.error : 'Map history is temporarily unavailable.')}</small>}
        {owner && !!result?.report?.unavailable?.length && <small><LocalText text="Unavailable provider reports ·" /> {result.report.unavailable.join(', ')}</small>}
        {result?.report && !history.length && <small><LocalText text="No stops or events with map locations in this view." /></small>}
      </div>}
      <TrackingMap vehicles={mapVehicles} zones={zone ? [zone] : zones} selected={selected}
        onSelect={(id) => { if (selected !== id) selectVehicle(id); }} history={history} />
      {!mapVehicles.some((item) => item.position) && <p><LocalText text="No positions are available for this view." /></p>}
      <ul className="gps-vehicles">
        {visible.map((item) => <li key={item.id}><button type="button" aria-pressed={selected===item.id} onClick={() => { if (selected !== item.id) selectVehicle(item.id); }}>
          <CarFront size={21} aria-hidden="true" /><span><strong>{item.plate}</strong><small>{item.branchName} · {item.make} {item.model}</small>{item.position && <small>{formatTime(item.position.at, true)}</small>}</span>
          <small>{item.position?.verified === false ? <LocalText text="Unverified last location" /> : item.position ? (item.stale?'Stale · ':'')+formatMetric(item.position.speed,'km/h') : item.linked?'Awaiting fix':'Tracker not linked'}</small>
        </button></li>)}
      </ul>
    </section>
    {linkNotice && <p role="status" className="office-notice">{translateInterface(linkNotice)}</p>}
    {visibleTrackers.length > 0 && <section className="card office-section gps-section">
      <div className="section-heading"><h2><LocalText text="Unlinked WegaGPS trackers" /> · {unlinked.length}</h2>
        <Link href="/office/fleet" className="text-link"><LocalText text="Register vehicle" /></Link>
      </div>
      <p><LocalText text="These trackers appear in the owner map. Register the vehicles and link their trackers to enable branch access and lesson reporting." /></p>
      <ul className="gps-vehicles gps-unlinked">{visibleTrackers.map((tracker) => {
        const pinId = `tracker:${tracker.id}`;
        return <li key={tracker.id}><button type="button" aria-pressed={selected === pinId} onClick={() => { if (selected !== pinId) selectVehicle(pinId); }}>
          <Radio size={20} aria-hidden="true" /><span><strong>{tracker.name}</strong><small>{tracker.id} · <LocalText text={tracker.deviceStatus === 'online' ? 'Online' : tracker.deviceStatus === 'offline' ? 'Offline' : 'Status unknown'} /></small>{tracker.lastContact && <small><LocalText text="Last contact" /> · {formatTime(tracker.lastContact, true)}</small>}</span>
          <small>{tracker.position ? <>{tracker.stale && <><LocalText text="Stale fix" /> · </>}{formatTime(tracker.position.at, true)}</> : <LocalText text="Awaiting fix" />}</small>
        </button><button className="gps-pair-action" type="button" onClick={() => { setPairing(tracker); setLinkNotice(''); }}>
          <LocalText text="Link tracker" />
        </button></li>;
      })}</ul>
      {selectedTracker?.position && <PositionFacts point={selectedTracker.position} currentIgnition={selectedTracker.currentIgnition ?? null} />}
      {selectedTracker && <details key={selectedTracker.id}><summary><LocalText text="Tracker history" /> · {selectedTracker.name}</summary>
        <DateReport path={`${base}/trackers/${selectedTracker.id}`} zones={zones} allowDownloads />
      </details>}
    </section>}
    {pairing && <TrackerPairing key={pairing.id} tracker={pairing} branches={branches} vehicles={vehicles}
      onClose={() => setPairing(undefined)} onLinked={(id) => {
        setPairing(undefined);
        setSelected(id);
        setLinkNotice('Tracker linked.');
        setRevision((value) => value + 1);
      }} />}
    {current && <VehicleReport key={current.id} item={current} owner={owner} zones={zones} refresh={() => setRevision((value) => value+1)} />}
  </div>;
}

function TrackerPairing({ tracker, branches, vehicles, onClose, onLinked }: {
  tracker: UnlinkedTracker; branches: Branch[]; vehicles: Vehicle[]; onClose: () => void; onLinked: (id: string) => void;
}) {
  const { t } = useLocale();
  const [mode, setMode] = useState<'existing' | 'new'>(vehicles.length ? 'existing' : 'new');
  const [branchIds, setBranchIds] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [confirmedDevice, setConfirmedDevice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const vehicle = vehicles.find(({ id }) => id === target);
  const confirmed = Boolean(vehicle?.deviceId && vehicle.deviceId === confirmedDevice);
  const [requestId] = useState(() => crypto.randomUUID());
  const focus = useCallback((element: HTMLElement | null) => element?.focus(), []);

  async function save(work: () => Promise<string>) {
    setBusy(true);
    setError('');
    try { onLinked(await work()); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not link the tracker.'); }
    finally { setBusy(false); }
  }

  return <section className="card office-section gps-section gps-pairing" aria-label={t('Link tracker')}
    ref={focus} tabIndex={-1}>
    <div className="section-heading">
      <h2><LocalText text="Link tracker" /> · {tracker.name} ({tracker.id})</h2>
      <button type="button" className="dmt-secondary" disabled={busy} onClick={onClose}><LocalText text="Close" /></button>
    </div>
    <div className="staff-segments" role="group" aria-label={t('Link tracker')}>
      <button type="button" aria-pressed={mode === 'existing'} disabled={busy || !vehicles.length}
        onClick={() => { setMode('existing'); setError(''); }}><LocalText text="Existing vehicle" /></button>
      <button type="button" aria-pressed={mode === 'new'} disabled={busy}
        onClick={() => { setMode('new'); setError(''); }}><LocalText text="Register vehicle" /></button>
    </div>
    {error && <p className="staff-error" role="alert">{t(error)}</p>}
    {mode === 'existing' ? <form className="gps-controls" onSubmit={(event) => {
      event.preventDefault();
      if (!vehicle || (vehicle.linked && !confirmed)) return;
      void save(async () => {
        await apiRequest(`${base}/vehicles/${vehicle.id}/tracker`, {
          body: { deviceId: tracker.id, expectedDeviceId: vehicle.deviceId ?? null },
        });
        return vehicle.id;
      });
    }}>
      <label className="office-field"><span><LocalText text="Choose a vehicle" /></span>
        <select required value={target} disabled={busy} onChange={(event) => {
          setTarget(event.target.value); setConfirmedDevice(null);
        }}>
          <option value=""><LocalText text="Choose a vehicle" /></option>
          {vehicles.map((item) => <option key={item.id} value={item.id}>
            {item.plate} · {item.branchName}{item.linked ? ` · ${t('Tracker already linked')}` : ''}
          </option>)}
        </select>
      </label>
      {vehicle?.linked && <label className="office-check">
        <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => setConfirmedDevice(event.target.checked ? vehicle.deviceId ?? null : null)} />
        <LocalText text="Replace the current tracker" /> ({vehicle.deviceId})
      </label>}
      <button type="submit" className="button-primary" disabled={busy || !vehicle || (vehicle.linked && !confirmed)}>
        <LocalText text={vehicle?.linked ? 'Replace tracker' : 'Link tracker'} />
      </button>
    </form> : <>
      <VehicleBranchSelection branches={branches} value={branchIds} onChange={setBranchIds} disabled={busy} />
      <FleetForm kind="vehicle" busy={busy} initialPlate={/^[a-z0-9][a-z0-9 -]{1,22}[a-z0-9]$/i.test(tracker.name) ? tracker.name : undefined}
        submitLabel="Register and link tracker" onClose={onClose}
        onSave={(input) => void save(async () => {
          const result = await apiRequest<{ id: string }>(`${base}/trackers/${tracker.id}/register`, {
            body: { branch:branchIds.length===1 ? branchIds[0] : null, vehicle: { ...input, id: requestId,branchIds } },
          });
          return result.id;
        })} />
    </>}
  </section>;
}

function VehicleReport({ item,owner,zones,refresh }: { item:Vehicle; owner:boolean; zones:Zone[]; refresh:() => void }) {
  const { t: translateInterface } = useLocale();
  const [device,setDevice] = useState(item.deviceId ?? '');
  const [trackers,setTrackers] = useState<Tracker[]>([]);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const path = `${base}/vehicles/${item.id}`;
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      await apiRequest(`${path}/tracker`,{ body:{ deviceId:device.trim() || null } });
      setNotice(device.trim()?'Tracker linked.':'Tracker unlinked.'); refresh();
    } catch(failure) { setError(failure instanceof Error?failure.message:'Could not update the tracker.'); }
    finally { setBusy(false); }
  }
  return <section className="card office-section gps-section">
    <h2>{item.plate} <LocalText text={"· Vehicle history"} /></h2>
    <dl className="gps-facts"><div><dt><LocalText text={"GPS odometer"} /></dt><dd>{formatMetric(item.odometer,'km')}</dd></div>
      <div><dt><LocalText text={"Opening odometer"} /></dt><dd>{formatMetric(item.startingOdometer,'km')}</dd></div>
      <div><dt><LocalText text={"Tracker status"} /></dt><dd>{item.deviceStatus ?? (item.linked?'Awaiting status':'Tracker not linked')}</dd></div></dl>
    {item.position?.verified === false && <p><LocalText text="Unverified last location" /></p>}
    {item.position && <details><summary><LocalText text={"Latest position and sensors ·"} /> {formatTime(item.position.at)}</summary><PositionFacts point={item.position} currentIgnition={item.currentIgnition ?? null} /></details>}
    {owner && <form className="gps-controls" onSubmit={(event) => void save(event)}>
      <label className="office-field"><span><LocalText text={"WegaGPS device ID"} /></span><input value={device} inputMode="numeric" pattern="[0-9]{1,20}" maxLength={20}
        placeholder={translateInterface("Enter numeric device ID")} onChange={(event) => setDevice(event.target.value)} /></label>
      {trackers.length > 0 && <label className="office-field"><span><LocalText text={"Available WegaGPS trackers"} /></span><select value={trackers.some((tracker) => tracker.id===device)?device:''}
        onChange={(event) => { if (event.target.value) setDevice(event.target.value); }}>
        <option value=""><LocalText text={"Choose a tracker"} /></option>
        {trackers.map(({ id,name,linkedPlate,disabled }) => <option key={id} value={id} disabled={disabled || Boolean(linkedPlate && linkedPlate!==item.plate)}>
          {name ?? id} · {id}{linkedPlate && ` · ${linkedPlate}`}</option>)}
      </select></label>}
      <button type="button" className="dmt-secondary" disabled={busy} onClick={() => void (async () => {
        setBusy(true); setError(''); setNotice('');
        try {
          const result=await apiRequest<{ state:string; items:Tracker[] }>(`${base}/trackers`);
          setTrackers(result.items);
          if (!result.items.length) setNotice(result.state==='disabled'?'The tracker directory is available after activation.':'No trackers were found.');
        } catch(failure) { setError(failure instanceof Error?failure.message:'Could not load available trackers.'); }
        finally { setBusy(false); }
      })()}><LocalText text={"Find trackers"} /></button>
      <button type="submit" className="dmt-secondary" disabled={busy || device.trim()===(item.deviceId ?? '')}>{device.trim()?'Save tracker link':'Unlink tracker'}</button>
    </form>}
    {notice && <p role="status">{translateInterface(notice)}</p>}
    {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
    <DateReport path={path} zones={zones} diagnostics={owner} />
    {owner && item.deviceId && <details><summary><LocalText text="Tracker history" /></summary>
      <DateReport key={item.deviceId} path={`${base}/trackers/${item.deviceId}`} zones={zones} allowDownloads />
    </details>}
  </section>;
}

function DateReport({ path,zones,allowDownloads = false, diagnostics = allowDownloads }: { path:string; zones:Zone[]; allowDownloads?:boolean; diagnostics?:boolean }) {
  const { t } = useLocale();
  const [from,setFrom] = useState(() => colombo(new Date(Date.now()-86400_000)));
  const [to,setTo] = useState(() => colombo(new Date()));
  const [query,setQuery] = useState('');
  const [error,setError] = useState('');
  return <div className="gps-report">
    <form className="gps-controls" onSubmit={(event) => {
      event.preventDefault();
      const start=new Date(`${from}+05:30`);
      const end=new Date(`${to}+05:30`);
      if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start>=end || end.getTime()-start.getTime()>7*86400_000 || end.getTime()>Date.now()+60_000) {
        setError('Choose a period of up to seven days ending at or before now.'); return;
      }
      setError('');
      setQuery(new URLSearchParams({ from:start.toISOString(),to:end.toISOString() }).toString());
    }}>
      <label className="office-field"><span><LocalText text={"From (Sri Lanka time)"} /></span><input required type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label className="office-field"><span><LocalText text={"To (Sri Lanka time)"} /></span><input required type="datetime-local" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      <button type="submit" className="button-primary"><Route size={17} aria-hidden="true" /> <LocalText text={"Load route"} /></button>
    </form>
    {error && <p role="alert">{t(error)}</p>}
    {query && <TelemetryReport key={query} endpoint={`${path}/report?${query}`} vehicle zones={zones} diagnostics={diagnostics} />}
    {allowDownloads && query && <div className="gps-controls"><strong><LocalText text="Download report" /></strong>
      {['xlsx','csv','kml','gpx'].map((format) => <a className="text-link" key={format}
        href={`${process.env.NEXT_PUBLIC_API_ORIGIN ?? ''}/api/v1${path}/export?${query}&format=${format}`}>{format.toUpperCase()}</a>)}
    </div>}
  </div>;
}

type Health = { id:string; model?:string|null; category?:string|null; disabled?:boolean;
  network?:{radioType?:string|null;cellCount?:number|null;wifiCount?:number|null}|null;channels?:Record<string,number|null>; name?:string; status?:string; lastContact?:string; fixAt?:string; batteryLevel?:number; charging?:boolean; signal?:number };
function FleetInsights({ branch }: { branch:string }) {
  const { t } = useLocale();
  const [health,setHealth] = useState<Health[]>();
  const [activity,setActivity] = useState<FleetActivity>();
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [day,setDay] = useState(() => colombo(new Date(Date.now()-86400_000)).slice(0,10));
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      void apiRequest<Health[]>(`${base}/health`,undefined,controller.signal).then(setHealth).catch((failure:Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    };
    refresh();
    const timer = window.setInterval(refresh,15000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);
  return <div className="gps-workspace">
    <section className="card office-section gps-section">
      <h2><LocalText text="Fleet activity" /></h2>
      <form className="gps-controls" onSubmit={(event) => {
        event.preventDefault(); setBusy(true); setError('');
        const start = new Date(`${day}T00:00:00+05:30`);
        if (!Number.isFinite(start.getTime()) || start.getTime() >= Date.now()) {
          setBusy(false); setError('Choose a date with recorded activity.'); return;
        }
        const end = new Date(Math.min(Date.now(),start.getTime()+86400_000));
        const query = new URLSearchParams({ from:start.toISOString(),to:end.toISOString(), ...(branch && { branch }) });
        void apiRequest<FleetActivity>(`${base}/activity?${query}`).then(setActivity)
          .catch((failure:Error) => setError(failure.message)).finally(() => setBusy(false));
      }}>
        <label className="office-field"><span><LocalText text="Date" /></span><input required type="date" max={colombo(new Date()).slice(0,10)} value={day} onChange={(event) => setDay(event.target.value)} /></label>
        <button className="button-primary" disabled={busy}><LocalText text="Load activity" /></button>
      </form>
      {activity && <FleetAnalytics activity={activity} />}
      {activity?.items.length === 0 && <p><LocalText text="No linked vehicles in this view." /></p>}
      {activity && activity.linked > activity.items.length && <p><LocalText text="Showing the first 20 vehicles. Choose a branch to narrow the report." /></p>}
      <ul className="gps-activity">{activity?.items.map((item) => <li key={item.id}>
        <strong>{item.plate} · {item.branch}</strong>
        {item.state === 'ready' ? <dl className="gps-facts">
          <div><dt><LocalText text="Distance" /></dt><dd>{formatMetric(item.distanceMeters == null ? null : item.distanceMeters/1000,'km')}</dd></div>
          <div><dt><LocalText text="Engine time" /></dt><dd>{formatMetric(item.engineMilliseconds == null ? null : item.engineMilliseconds/3600000,'h')}</dd></div>
          <div><dt><LocalText text="Trips" /></dt><dd>{item.tripCount ?? '—'}</dd></div>
          <div><dt><LocalText text="Stops" /></dt><dd>{item.stopCount ?? '—'}</dd></div>
        </dl> : <p><LocalText text={item.state === 'unavailable' ? 'Report unavailable' : 'No records in this period.'} /></p>}
        {item.offline && <p><LocalText text="Offline" /></p>}
      </li>)}</ul>
    </section>
    {error && <p role="alert" className="staff-error">{t(error)}</p>}
    <ExtendedFleetInsights key={branch} branch={branch} />
    {!branch && <section className="card office-section gps-section">
      <h2><LocalText text="Tracker health" /></h2>
      {health?.length === 0 && <p><LocalText text="No trackers were found." /></p>}
      <ul className="gps-activity">{health?.map((item) => <li key={item.id}>
        <strong>{item.name ?? item.id} · {item.id}</strong> · <LocalText text={item.status === 'online' ? 'Online' : item.status === 'offline' ? 'Offline' : 'Status unknown'} />
        <dl className="gps-facts">
          <div><dt><LocalText text="Last contact" /></dt><dd>{item.lastContact ? formatTime(item.lastContact,true) : '—'}</dd></div>
          <div><dt><LocalText text="GPS fix" /></dt><dd>{item.fixAt ? formatTime(item.fixAt,true) : '—'}</dd></div>
          <div><dt><LocalText text="Battery level" /></dt><dd>{formatMetric(item.batteryLevel,'%')}</dd></div>
          <div><dt><LocalText text="Charging" /></dt><dd>{item.charging == null ? '—' : <LocalText text={item.charging ? 'Yes' : 'No'} />}</dd></div>
          <div><dt><LocalText text="Signal strength" /></dt><dd>{item.signal ?? '—'}</dd></div>
          {item.model && <div><dt><LocalText text="Tracker model" /></dt><dd>{item.model}</dd></div>}
          {item.category && <div><dt><LocalText text="Category" /></dt><dd>{item.category}</dd></div>}
          {item.disabled && <div><dt><LocalText text="Status" /></dt><dd><LocalText text="Disabled" /></dd></div>}
          {item.network && <div><dt><LocalText text="Network observations" /></dt><dd>
            {item.network.radioType ?? '—'} · {item.network.cellCount ?? '—'} <LocalText text="cell towers" /> · {item.network.wifiCount ?? '—'} Wi-Fi
          </dd></div>}
          {Object.entries(item.channels ?? {}).map(([channel,value]) => value == null ? null : <div key={channel}>
            <dt><LocalText text="Raw channel" /> · {channel.toUpperCase()}</dt><dd>{value}</dd>
          </div>)}
        </dl>
        <TrackerCapabilities id={item.id} />
      </li>)}</ul>
    </section>}
  </div>;
}

function LessonArchive({ branch }: { branch:string }) {
  const { t: translateInterface } = useLocale();
  const [page,setPage] = useState<Page>();
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const uri = `${base}/lessons?${new URLSearchParams(branch?{ branch }:{})}`;
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<Page>(uri,undefined,controller.signal).then(setPage).catch((failure:Error) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [uri]);
  async function older() {
    if (!page?.nextBefore || busy) return;
    setBusy(true); setError('');
    try {
      const next = await apiRequest<Page>(`${uri}&before=${page.nextBefore}`);
      setPage({ items:[...page.items,...next.items],nextBefore:next.nextBefore });
    } catch(failure) { setError(failure instanceof Error?failure.message:'Could not load lessons.'); }
    finally { setBusy(false); }
  }
  return <section className="card office-section gps-section">
    <h2><LocalText text={"Completed lesson archive"} /></h2>
    {error && <p className="staff-error" role="alert">{translateInterface(error)}</p>}
    {!page && !error && <p role="status"><LocalText text={"Loading completed lessons…"} /></p>}
    {page?.items.length===0 && <p><LocalText text={"No completed lessons in this view."} /></p>}
    {page?.items.map((item) => <article className="gps-archive-item" key={item.id}>
      <h3>{item.student}</h3><p>{item.branchName} · {item.instructor} · {item.plate} <LocalText text={"· Class"} /> {item.classCode}</p>
      <small>{formatTime(item.ended)}</small><LessonTelemetry id={item.id} />
    </article>)}
    {page?.nextBefore && <button className="dmt-secondary" type="button" disabled={busy} onClick={() => void older()}><LocalText text={"Load older lessons"} /></button>}
  </section>;
}
