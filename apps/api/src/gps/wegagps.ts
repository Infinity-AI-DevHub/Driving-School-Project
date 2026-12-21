import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';
import { geofenceBoundary } from './geofences';
import { config } from '../infrastructure/config';

const base = 'https://portal.wegagps.lk/api';
export class WegaGpsSessionError extends Error {}
export const providerId = z.union([z.number().int().positive().max(Number.MAX_SAFE_INTEGER).transform(String), z.string().regex(/^[1-9]\d{0,19}$/)]);
const timestamp = z.iso.datetime({ offset: true });
const optionalNumber = z.number().finite().nullish();
const positionSchema = z.object({
  id: providerId.optional(), deviceId: providerId, fixTime: timestamp, deviceTime: timestamp.nullish(), serverTime: timestamp.nullish(),
  latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), valid: z.boolean(),
  speed: z.number().min(0).nullish(), course: z.number().min(0).max(360).nullish(),
  altitude: optionalNumber, accuracy: optionalNumber, address: z.string().max(500).nullish(),
  protocol: z.string().max(40).nullish(), geofenceIds: z.array(providerId).max(100).nullish().transform((ids) => ids ?? undefined),
  network: z.object({
    radioType: z.string().max(32).nullish(),
    cellTowers: z.array(z.unknown()).max(100).optional(),
    wifiAccessPoints: z.array(z.unknown()).max(100).optional(),
  }).nullish().catch(null),
  attributes: z.record(z.string(), z.unknown()).default({}),
});
const deviceSchema = z.object({ id: providerId, name: z.string().max(200).optional(), status: z.string().max(40).optional(),
  model: z.string().max(100).nullish(), category: z.string().max(60).nullish(), positionId: providerId.nullish(), disabled: z.boolean().optional(), lastUpdate: timestamp.nullish() });
const eventSchema = z.object({ deviceId: providerId, type: z.string().max(80), eventTime: timestamp, positionId: providerId.nullish().catch(null), geofenceId: providerId.nullish().catch(null),
  maintenanceId: providerId.nullish().catch(null),
  attributes: z.object({
    alarm: z.string().max(100).optional(), overspeed: optionalNumber, speedLimit: optionalNumber,
  }).nullish().catch(null),
});
const summarySchema = z.object({ deviceId: providerId, distance: optionalNumber, maxSpeed: optionalNumber, averageSpeed: optionalNumber,
  spentFuel: optionalNumber, engineHours: optionalNumber });
const activitySchema = z.object({ deviceId: providerId, duration: optionalNumber, startTime: timestamp, endTime: timestamp,
  address: z.string().max(500).nullish(), startAddress: z.string().max(500).nullish(), endAddress: z.string().max(500).nullish(),
  distance: optionalNumber, maxSpeed: optionalNumber, averageSpeed: optionalNumber, spentFuel: optionalNumber, engineHours: optionalNumber,
  latitude: optionalNumber.catch(null), longitude: optionalNumber.catch(null), lat: optionalNumber, lon: optionalNumber,
}).transform(({ latitude, longitude, lat, lon, ...row }) => {
  const validPair = (x: number | null | undefined, y: number | null | undefined) =>
    x != null && y != null && Math.abs(x) <= 90 && Math.abs(y) <= 180 && (x !== 0 || y !== 0);
  if (validPair(latitude, longitude)) return { ...row, lat: latitude, lon: longitude };
  return validPair(lat, lon) ? { ...row, lat, lon } : { ...row, lat: null, lon: null };
});
const sensorsSchema = z.object({
  ignition: z.boolean().nullish(), motion: z.boolean().nullish(),
  totalDistance: z.number().min(0).max(999999999999).nullish(), odometer: optionalNumber, batteryLevel: optionalNumber,
  power: optionalNumber, battery: optionalNumber, charge: z.boolean().nullish(), fuel: optionalNumber, fuelLevel: optionalNumber, rpm: optionalNumber,
  io1: optionalNumber, io2: optionalNumber, io3: optionalNumber, io4: optionalNumber, io5: optionalNumber,
  hours: optionalNumber, sat: optionalNumber, rssi: optionalNumber, alarm: z.string().max(100).nullish(),
});
export const speedKmh = (knots: number | null | undefined) => knots == null ? null : knots * 1.852;

export function positions(input: unknown, includeUnverified = false) {
  return validRows(input, positionSchema).filter((point) => (point.valid || includeUnverified) && (point.latitude !== 0 || point.longitude !== 0)).map(({ latitude, longitude, speed, course, fixTime, attributes, network, ...details }) => {
    const sensors = sensorsSchema.partial().safeParse(attributes);
    // Parse recognized sensors independently so a faulty sensor cannot discard the fix.
    const values = sensors.success ? sensors.data : Object.fromEntries(Object.entries(sensorsSchema.shape).flatMap(([key, schema]) => {
      const value = schema.safeParse(attributes[key]);
      return value.success && value.data != null ? [[key, value.data]] : [];
    })) as z.infer<typeof sensorsSchema>;
    return { ...details, lat: latitude, lng: longitude, at: new Date(fixTime).toISOString(), speed: speedKmh(speed),
      network: network ? { radioType: network.radioType ?? null, cellCount: network.cellTowers?.length ?? null,
        wifiCount: network.wifiAccessPoints?.length ?? null } : null,
      heading: course ?? null, ignition: values.ignition ?? null, sensors: values };
  });
}
export type Fix = ReturnType<typeof positions>[number];

// A parked tracker can send a new sensor packet while reusing its previous GPS fix.
export function observationTime(fix: Pick<Fix, 'at' | 'deviceTime'>, now = Date.now()) {
  const gpsTime = Date.parse(fix.at);
  const deviceTime = fix.deviceTime ? Date.parse(fix.deviceTime) : NaN;
  return Number.isFinite(deviceTime) && deviceTime >= gpsTime && deviceTime <= now + 60_000 ? deviceTime : gpsTime;
}

export function currentIgnition(fix: Fix | null | undefined, status: string | null | undefined, now = Date.now()) {
  if (!fix || fix.valid === false || status !== 'online') return null;
  const age = now - observationTime(fix, now);
  return age >= -60_000 && age <= 120_000 ? fix.ignition ?? null : null;
}

export const devices = (input: unknown) => validRows(input, deviceSchema);
const summaries = (input: unknown) => validRows(input, summarySchema);
const activity = (input: unknown) => validRows(input, activitySchema);
export const events = (input: unknown) => validRows(input, eventSchema);

function validRows<T extends z.ZodType>(data: unknown, schema: T): z.infer<T>[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((item: unknown) => {
    const row = schema.safeParse(item);
    return row.success ? [row.data] : [];
  });
}

async function boundedBody(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty provider response');
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const input = await reader.read();
      if (input.done) break;
      length += input.value.length;
      if (length > 12_000_000) throw new Error('Provider response exceeds the report limit');
      chunks.push(input.value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  return Buffer.concat(chunks);
}

@Injectable()
export class WegaGps {
  readonly enabled = config.WEGAGPS_ENABLED === 'true' && Boolean(config.WEGAGPS_API_KEY && config.WEGAGPS_API_KEY !== 'WEGAGPS_API_KEY_PLACEHOLDER');
  private pending = 0;
  private readonly cache = new Map<string, { expires: number; result: Promise<unknown> }>();

  async socketCredentials() {
    const response = await fetch(`${base}/session?${new URLSearchParams({ token: config.WEGAGPS_API_KEY ?? '' })}`, {
      redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    const session = response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).find((cookie) => cookie.startsWith('JSESSIONID='));
    await response.body?.cancel();
    if ([400,401,403].includes(response.status) || (response.ok && !session)) throw new WegaGpsSessionError('Provider session rejected');
    if (!response.ok) throw new Error('WegaGPS socket session unavailable');
    return { url: base.replace(/^https:/,'wss:') + '/socket', cookie: session };
  }

  async latest() { return positions(await this.get('/positions')); }
  async lastKnown(positionIds: string[]) {
    if (!positionIds.length) return [];
    const batches: string[][] = [];
    for (let index = 0; index < positionIds.length; index += 50) batches.push(positionIds.slice(index,index+50));
    const fixes: Fix[] = [];
    for (const ids of batches) {
      const query = new URLSearchParams(ids.map((id) => ['id',id]));
      fixes.push(...positions(await this.get(`/positions?${query}`), true));
    }
    return fixes;
  }

  async listDevices() { return devices(await this.get('/devices')); }

  async zones() {
    const schema = z.object({ id: providerId, name: z.string().max(200), area: z.string().max(100000) });
    return validRows(await this.get('/geofences'), schema).map(({ id, name, area }) => ({
      id, name, boundary: geofenceBoundary(area),
    }));
  }

  async visits(deviceId: string, from: string, to: string) {
    const query = new URLSearchParams({ deviceId, from, to });
    const schema = z.object({ deviceId: providerId, geofenceId: providerId, startTime: timestamp, endTime: timestamp });
    return validRows(await this.get(`/reports/geofences?${query}`),schema)
      .filter((visit) => visit.deviceId === deviceId && Date.parse(visit.startTime) < Date.parse(to) &&
        Date.parse(visit.endTime) > Date.parse(from) && Date.parse(visit.endTime) >= Date.parse(visit.startTime))
      .map(({ geofenceId, startTime, endTime }) => ({ geofenceId, startTime, endTime }));
  }

  async download(deviceId: string, from: string, to: string, format: 'csv' | 'kml' | 'gpx' | 'xlsx') {
    const path = format === 'xlsx' ? '/reports/summary/xlsx' : `/positions/${format}`;
    const query = new URLSearchParams({ deviceId, from, to });
    try {
      const response = await fetch(base + path + '?' + query, {
        headers: { Authorization: `Bearer ${config.WEGAGPS_API_KEY}` }, redirect: 'error', signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) { await response.body?.cancel(); throw new Error('Provider export unavailable'); }
      const data = await boundedBody(response);
      if (format === 'xlsx' && data.subarray(0,2).toString() !== 'PK') throw new Error('Unexpected spreadsheet response');
      if (format !== 'xlsx' && /<(?:!doctype html|html)[\s>]/i.test(data.subarray(0,512).toString())) {
        throw new Error('Unexpected export response');
      }
      return data;
    } catch {
      throw new ServiceUnavailableException('WegaGPS export is temporarily unavailable.');
    }
  }

  async commandTypes(deviceId: string) {
    return validRows(await this.get(`/commands/types?${new URLSearchParams({ deviceId })}`),
      z.object({ type:z.string().max(80) })).map(({ type }) => type);
  }

  async cameraStatus(deviceId: string) {
    const response = await fetch(`${base}/stream/${deviceId}/1/live.m3u8`, {
      headers:{ Authorization:`Bearer ${config.WEGAGPS_API_KEY}` },
      signal:AbortSignal.timeout(5000),redirect:'error',
    });
    const reader = response.body?.getReader();
    if (!reader) return 'unavailable';
    try {
      if (!response.ok || !response.headers.get('content-type')?.includes('mpegurl')) return 'unavailable';
      const { value } = await reader.read();
      const playlist = new TextDecoder().decode(value?.subarray(0,8192));
      if (!playlist.startsWith('#EXTM3U')) return 'unavailable';
      return playlist.split(/\r?\n/).some((line) => line.trim() && !line.startsWith('#')) ? 'segments' : 'empty';
    } finally { await reader.cancel().catch(() => {}); }
  }

  async summary(deviceId: string, from: string, to: string) {
    const query = new URLSearchParams({ deviceId, from, to });
    return summaries(await this.get(`/reports/summary?${query}`)).find((row) => row.deviceId === deviceId);
  }

  async activity(deviceId: string, from: string, to: string) {
    const params = new URLSearchParams({ deviceId, from, to });
    const [summaryResult, tripsResult, stopsResult] = await Promise.allSettled(
      ['summary', 'trips', 'stops'].map((name) => this.get(`/reports/${name}?${params}`)),
    );
    const summary = summaryResult.status === 'fulfilled'
      ? summaries(summaryResult.value).find((row) => row.deviceId === deviceId) : undefined;
    const trips = tripsResult.status === 'fulfilled' ? activity(tripsResult.value).filter((row) => row.deviceId === deviceId) : null;
    const stops = stopsResult.status === 'fulfilled' ? activity(stopsResult.value).filter((row) =>
      row.deviceId === deviceId && Date.parse(row.endTime) >= Date.parse(from) && Date.parse(row.startTime) <= Date.parse(to)) : null;
    return { summary, trips, stops, available: [summaryResult, tripsResult, stopsResult].some(({ status }) => status === 'fulfilled') };
  }

  async report(deviceId: string, from: string, to: string, detailed: boolean) {
    const params = new URLSearchParams({ deviceId, from, to });
    const query = (name: string) => this.get(`/reports/${name}?${params}`);
    const names = detailed ? ['route','summary','trips','stops','events'] : ['route','summary'];
    const results = await Promise.allSettled(names.map((name) => query(name)));
    if (results[0].status === 'rejected' && results[1].status === 'rejected') throw results[0].reason;
    const [route,summary,trip,stop,event] = results.map((result) => result.status === 'fulfilled' ? result.value : undefined);
    return {
      unavailable: names.filter((_,index) => results[index].status === 'rejected'),
      points: positions(route).filter((point) => point.deviceId === deviceId && point.at >= from && point.at <= to)
        .sort((a,b) => a.at.localeCompare(b.at)),
      summary: summaries(summary).find((row) => row.deviceId === deviceId),
      trips: activity(trip).filter((row) => row.deviceId === deviceId),
      stops: activity(stop).filter((row) => row.deviceId === deviceId && Date.parse(row.endTime) >= Date.parse(from) && Date.parse(row.startTime) <= Date.parse(to)),
      events: events(event).filter((row) => row.deviceId === deviceId && Date.parse(row.eventTime) >= Date.parse(from) && Date.parse(row.eventTime) <= Date.parse(to)),
    };
  }

  private async get(path: string) {
    if (!this.enabled) throw new ServiceUnavailableException('WegaGPS is awaiting activation.');
    const existing = this.cache.get(path);
    if (existing && existing.expires > Date.now()) return existing.result;
    if (this.pending >= 16) throw new ServiceUnavailableException('GPS reports are busy. Try again shortly.');
    const oldest = this.cache.keys().next().value;
    if (this.cache.size >= 24 && oldest !== undefined) this.cache.delete(oldest);
    const result = this.request(path).catch(() => {
      this.cache.delete(path);
      throw new ServiceUnavailableException('WegaGPS data is temporarily unavailable. Try a shorter period or try again shortly.');
    });
    this.cache.set(path, { expires: Date.now()+30_000, result });
    return result;
  }

  private async request(path: string) {
    this.pending++;
    try {
      const response = await fetch(base + path, {
        headers: { Authorization: `Bearer ${config.WEGAGPS_API_KEY}`, Accept: 'application/json' },
        redirect: 'error', signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) { await response.body?.cancel(); throw new Error('Provider request failed'); }
      const data: unknown = JSON.parse((await boundedBody(response)).toString('utf8'));
      if (!Array.isArray(data)) throw new Error('Unexpected provider response');
      return data;
    } finally { this.pending--; }
  }
}
