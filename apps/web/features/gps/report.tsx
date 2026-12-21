'use client';

import { LocalText, useLocale } from '../localization/locale';

import { useEffect, useRef, useState } from 'react';
import { FastForward, Pause, Play, Rewind, SkipBack, SkipForward } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatMetric, formatTime, type Activity, type Fix, type Position, type Report, type Zone } from './data';
import { TrackingMap } from './tracking-map';
import './tracking.css';

export function PositionFacts({ point, currentIgnition }: { point: Position; currentIgnition?: boolean | null }) {
  const live = currentIgnition !== undefined;
  const sensorLabels: Record<string,string> = { totalDistance:'Tracker distance (m)',odometer:'Tracker odometer (m)',batteryLevel:'Battery level (%)',
    power:'External power (V)',battery:'Device battery (V)',fuel:'Fuel reading',fuelLevel:'Fuel level (%)',rpm:'Engine RPM',
    hours:'Engine running time (ms)',sat:'Satellites',rssi:'Signal strength',alarm:'Alarm',motion:'Movement detected',ignition:'Ignition' };
  return <dl className="gps-facts">
    {live && <>
      <div><dt><LocalText text="Current ignition" /></dt><dd><LocalText text={currentIgnition === null ? 'Ignition unknown' : currentIgnition ? 'Engine on' : 'Engine off'} /></dd></div>
      <div><dt><LocalText text="Last reported ignition" /></dt><dd><LocalText text={point.ignition === null ? 'Ignition unknown' : point.ignition ? 'Engine on' : 'Engine off'} /></dd></div>
    </>}
    {([[live ? 'Last recorded speed' : 'Speed',formatMetric(point.speed,'km/h')],['Heading',formatMetric(point.heading,'°')],['Altitude',formatMetric(point.altitude,'m')],
      ['Accuracy',formatMetric(point.accuracy,'m')],['GPS fix',formatTime(point.at)],['Coordinates',`${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`],
      ['Address',point.address],['Protocol',point.protocol],['Device time',point.deviceTime && formatTime(point.deviceTime)],
      ['Provider received',point.serverTime && formatTime(point.serverTime)],['Geofences',point.geofenceIds?.join(', ')]] as const)
      .filter(([,value]) => value).map(([label,value]) => <div key={label}><dt><LocalText text={label} /></dt><dd>{value}</dd></div>)}
    {Object.entries(sensorLabels).map(([key,label]) => {
      if (live && key === 'ignition') return null;
      const value = point.sensors[key];
      return value == null ? null : <div key={key}><dt><LocalText text={label} /></dt><dd>{typeof value==='boolean' ? <LocalText text={value?'Yes':'No'} /> : value}</dd></div>;
    })}
  </dl>;
}

function ActivityRows({ items, trips, onLocate }: { items: Activity[]; trips: boolean; onLocate?: (point: Fix) => void }) {
  return items.length ? <ul className="gps-activity">
    {items.map((item,index) => <li key={`${item.startTime}:${index}`}>
      <strong>{formatTime(item.startTime)} – {formatTime(item.endTime)}</strong>
      <p>{trips ? [item.startAddress,item.endAddress].filter(Boolean).join(' → ') : item.address}</p>
      <p>{formatMetric(Math.max(0,Date.parse(item.endTime)-Date.parse(item.startTime))/60000,'min')}{trips && ` · ${formatMetric(item.distance == null || item.distance < 0 ? null : item.distance/1000,'km')} · Max ${formatMetric(item.maxSpeed == null ? null : item.maxSpeed*1.852,'km/h')} · Average ${formatMetric(item.averageSpeed == null || item.averageSpeed < 0 ? null : item.averageSpeed*1.852,'km/h')}`}
        {item.spentFuel != null && ` · ${formatMetric(item.spentFuel,'L')}`}
        {item.engineHours != null && ` · Engine ${formatMetric(item.engineHours/3600000,'h')}`}</p>
      {onLocate && item.lat != null && item.lon != null && Math.abs(item.lat)<=90 && Math.abs(item.lon)<=180 &&
        <button type="button" className="dmt-secondary" onClick={() => {
          if (item.lat != null && item.lon != null) onLocate({ lat:item.lat,lng:item.lon,at:item.startTime,speed:0 });
        }}><LocalText text="Show on map" /></button>}
    </li>)}
  </ul> : <p><LocalText text={"No records in this period."} /></p>;
}

export function TelemetryReport({ endpoint, vehicle = false, zones, diagnostics = false }: { endpoint: string; vehicle?: boolean; zones?: Zone[]; diagnostics?:boolean }) {
  const { t: translateInterface } = useLocale();
  const [report,setReport] = useState<Report>();
  const [error,setError] = useState('');
  const [replay, setReplay] = useState<number>();
  const [direction,setDirection] = useState<-1|0|1>(0);
  const [playbackSpeed,setPlaybackSpeed] = useState(1);
  const [loadedEndpoint,setLoadedEndpoint] = useState('');
  const [located, setLocated] = useState<Fix>();
  const mapRegion = useRef<HTMLDivElement>(null);
  function locate(point: Fix) {
    setDirection(0);
    setLocated(point);
    mapRegion.current?.scrollIntoView({ block:'nearest' });
  }
  const [eventType, setEventType] = useState('');
  const points = report?.route?.flat() ?? [];
  const index = Math.min(replay ?? 0,Math.max(0,points.length-1));
  const replayPoint = located ?? (replay === undefined ? undefined : points[index]);

  function seek(next:number) {
    setDirection(0);
    setLocated(undefined);
    setReplay(Math.max(0,Math.min(next,points.length-1)));
  }

  function play(nextDirection:-1|1) {
    if (direction === nextDirection) { setDirection(0); return; }
    setLocated(undefined);
    setReplay(nextDirection === 1 && index === points.length-1 ? 0 :
      nextDirection === -1 && index === 0 ? points.length-1 : index);
    setDirection(nextDirection);
  }

  useEffect(() => {
    if (!direction || loadedEndpoint !== endpoint || points.length < 2) return;
    const interval = Math.min(350,60_000/(points.length-1))/playbackSpeed;
    const timer = window.setTimeout(() => {
      const next = Math.max(0,Math.min(index+direction,points.length-1));
      setReplay(next);
      if (next===0 || next===points.length-1) setDirection(0);
    },interval);
    return () => window.clearTimeout(timer);
  },[direction,index,points.length,playbackSpeed,endpoint,loadedEndpoint]);
  const filteredEvents = (report?.events ?? []).filter(({ type }) => !eventType || type === eventType);
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<Report>(endpoint,undefined,controller.signal).then(value => {
      if (!controller.signal.aborted) {
        setReport(value); setLoadedEndpoint(endpoint); setError('');
        setReplay(undefined); setLocated(undefined); setDirection(0); setEventType('');
      }
    }).catch((failure: Error) => {
      if (!controller.signal.aborted) { setError(failure.message); setLoadedEndpoint(endpoint); }
    });
    return () => controller.abort();
  }, [endpoint]);

  if (loadedEndpoint !== endpoint) return <p role="status"><LocalText text="Loading GPS report…" /></p>;
  if (error) return <p className="staff-error" role="alert">{translateInterface(diagnostics ? error : "GPS report is temporarily unavailable.")}</p>;
  if (!report) return <p role="status"><LocalText text={"Loading GPS report…"} /></p>;
  if (report.state !== 'ready') return <p role="status">{{
    disabled:diagnostics?'WegaGPS is awaiting activation.':'GPS report is temporarily unavailable.', unlinked:'No tracker was linked to this vehicle during the selected period.',
    empty:'WegaGPS has no telemetry for this period.',unrecorded:'No individual driving periods recorded.',
  }[report.state]}</p>;

  return <section className="gps-report">
    <p>{formatTime(report.from)} – {formatTime(report.to)} · {report.samples ?? 0} <LocalText text={"GPS fixes"} /></p>
    {diagnostics && report.providerMetricWarning && <p role="status"><LocalText text="WegaGPS returned negative trip readings. Those values are shown as unavailable." /></p>}
    {diagnostics && !!report.unavailable?.length && <p role="status"><LocalText text={"Unavailable provider reports ·"} /> {report.unavailable.join(', ')}</p>}
    {!vehicle && <p><LocalText text={"GPS fixes within the recorded individual driving periods. Distance and speed are estimates from those fixes."} /></p>}
    <dl className="gps-facts">
      {([['Distance',formatMetric(report.distanceMeters == null ? null : report.distanceMeters/1000,'km')],
        ['Average speed',formatMetric(report.averageSpeed,'km/h')],['Minimum recorded speed',formatMetric(report.minimumSpeed,'km/h')],
        ['Maximum speed',formatMetric(report.maximumSpeed,'km/h')],
        ...(vehicle ? [['Reported fuel',formatMetric(report.fuelLitres,'L')],['Engine time',formatMetric(report.engineMilliseconds == null ? null : report.engineMilliseconds/3600000,'h')],['Time on trips',formatMetric(report.tripMinutes,'min')],['Time stopped',formatMetric(report.stopMinutes,'min')]] : [])] as [string,string][])
        .map(([name,value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
    <div ref={mapRegion}>{(points.length > 0 || located) && <TrackingMap route={report.route} zones={zones} replayPoint={replayPoint} />}</div>
    {points.length > 1 && <div className="gps-replay-player">
      <label className="office-field">
        <span><LocalText text="Route replay" /> · {formatTime((replayPoint ?? points[index]).at,true)} · {formatMetric((replayPoint ?? points[index]).speed,'km/h')}</span>
        <input type="range" min={0} max={points.length-1} value={index} onChange={event=>seek(Number(event.target.value))} />
      </label>
      <div className="gps-replay-controls">
        <div className="gps-replay-buttons">
          <button type="button" className="dmt-secondary" title={translateInterface('Go to start')} aria-label={translateInterface('Go to start')} onClick={()=>seek(0)}><SkipBack size={18}/></button>
          <button type="button" className="dmt-secondary" title={translateInterface('Rewind route')} aria-label={translateInterface('Rewind route')} aria-pressed={direction===-1} onClick={()=>play(-1)}><Rewind size={18}/></button>
          <button type="button" className="button-primary" onClick={()=>direction ? setDirection(0) : play(1)}>
            {direction ? <Pause size={19}/> : <Play size={19}/>}<LocalText text={direction ? 'Pause' : 'Play'} />
          </button>
          <button type="button" className="dmt-secondary" title={translateInterface('Skip forward')} aria-label={translateInterface('Skip forward')} onClick={()=>seek(index+Math.max(1,Math.floor(points.length*.05)))}><FastForward size={18}/></button>
          <button type="button" className="dmt-secondary" title={translateInterface('Go to end')} aria-label={translateInterface('Go to end')} onClick={()=>seek(points.length-1)}><SkipForward size={18}/></button>
        </div>
        <label className="gps-replay-speed"><span><LocalText text="Playback speed" /></span>
          <select value={playbackSpeed} onChange={event=>setPlaybackSpeed(Number(event.target.value))}>
            {[1,1.5,2,2.5,3].map(speed=><option key={speed} value={speed}>{speed}×</option>)}
          </select>
        </label>
      </div>
    </div>}
    {(vehicle || Boolean(report.stopCount || report.eventCount)) && <>
      {vehicle && <details><summary><LocalText text={"Trips ("} />{report.tripCount})</summary><ActivityRows trips items={report.trips ?? []} /></details>}
      <details><summary><LocalText text={"Stops ("} />{report.stopCount})</summary><ActivityRows trips={false} items={report.stops ?? []} onLocate={locate} /></details>
      <details><summary><LocalText text={"Events ("} />{report.eventCount})</summary>
        <label className="office-field"><span><LocalText text="Event type" /></span><select value={eventType} onChange={(event) => setEventType(event.target.value)}>
          <option value=""><LocalText text="All events" /></option>
          {[...new Set(report.events?.map(({ type }) => type))].sort().map((type) => <option key={type}>{type}</option>)}
        </select></label>
        {filteredEvents.length === 0 && <p><LocalText text="No records in this period." /></p>}
        <ul className="gps-activity">
          {filteredEvents.map(({ type,eventTime,position,geofenceId,maintenanceId,attributes },index) => <li key={`${eventTime}:${index}`}>
            <strong>{type}</strong><p>{formatTime(eventTime,true)}{geofenceId && ` · ${zones?.find(({ id }) => id === geofenceId)?.name ?? geofenceId}`}</p>
            {maintenanceId && <p><LocalText text="Provider maintenance ID" /> · {maintenanceId}</p>}
            {attributes?.alarm && <p><LocalText text="Alarm" /> · {attributes.alarm}</p>}
            {attributes?.speedLimit != null && <p><LocalText text="Reported speed limit" /> · {attributes.speedLimit}</p>}
            {attributes?.overspeed != null && <p><LocalText text="Provider overspeed reading" /> · {attributes.overspeed}</p>}
            {position && <button type="button" className="dmt-secondary" onClick={() => locate(position)}><LocalText text="Show on map" /></button>}
          </li>)}
        </ul>
      </details>
      {diagnostics && report.visitsUnavailable && <p role="status"><LocalText text="Geofence history is unavailable." /></p>}
      {report.visits && !report.visitsUnavailable && <details><summary><LocalText text="Geofence visits" /> · {report.visits.length}</summary>
        {report.visits.length === 0 && <p><LocalText text="No records in this period." /></p>}
        <ul className="gps-activity">{report.visits.map(({ geofenceId, startTime, endTime }, index) => <li key={`${geofenceId}:${startTime}:${index}`}>
          <strong>{zones?.find(({ id }) => id === geofenceId)?.name ?? geofenceId}</strong>
          <p>{formatTime(startTime)} → {formatTime(endTime)} · {formatMetric((Date.parse(endTime)-Date.parse(startTime))/60000,'min')}</p>
        </li>)}</ul>
      </details>}
      {[report.tripCount, report.stopCount, report.eventCount].some((count) => (count ?? 0) > (report.detailLimit ?? Infinity)) &&
        <p><LocalText text="Some lists are shortened. Select a shorter date range to see more entries." /></p>}
      {report.latestRouteFix && <details><summary><LocalText text={"Last route fix and recorded sensors"} /></summary><PositionFacts point={report.latestRouteFix} /></details>}
    </>}
  </section>;
}

export function LessonTelemetry({ id, student = false, period, topic }: { id: string; student?: boolean; period?: string; topic?: string }) {
  const [open,setOpen] = useState(false);
  return <div className="gps-lesson">
    <button type="button" className="dmt-secondary" aria-expanded={open} onClick={() => setOpen(!open)}><LocalText text={open?'Hide lesson route':'View lesson route'}/></button>
    {open && <TelemetryReport endpoint={(student ? `/student/training/bookings/${id}/gps` : `/staff/gps/lessons/${id}`) + (period ? `?period=${period}` : topic ? `?topic=${encodeURIComponent(topic)}` : '')} />}
  </div>;
}
