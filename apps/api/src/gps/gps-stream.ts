import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import WebSocket from 'ws';
import { Connections } from '../infrastructure/connections';
import { currentIgnition, devices, type Fix, observationTime, positions, WegaGps, WegaGpsSessionError } from './wegagps';

const sqlDate = (iso: string) => iso.slice(0,23).replace('T',' ');

@Injectable()
export class GpsStream implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GpsStream.name);
  private socket?: WebSocket;
  private retry?: NodeJS.Timeout;
  private heartbeat?: NodeJS.Timeout;
  private stopped = false;
  private failures = 0;
  private draining = false;
  private alive = false;
  private readonly latestFixes = new Map<string, Fix>();
  private readonly unverifiedLocations = new Map<string, { lat: number; lng: number; at: string }>();

  unverifiedLocation(deviceId: string) { return this.unverifiedLocations.get(deviceId); }

  latestReadingForFix(deviceId: string, stored: Fix) {
    const latest = this.latestFixes.get(deviceId);
    // Refresh sensors for the same stored location without changing historical GPS mileage.
    return latest && latest.at === stored.at && observationTime(latest) > observationTime(stored) ? latest : stored;
  }

  private readonly trackers = new Map<string, ReturnType<typeof devices>[number]>();
  private readonly fixes = new Map<string, Fix>();
  private readonly statuses = new Map<string, string>();
  private known = new Set<string>();
  private refreshedAt = 0;
  private latestSocketFixAt: string | null = null;

  private connectionIssue: 'credentials' | 'connection' | null = null;
  private snapshotFailed = false;
  private storageFailed = false;

  get diagnostics() {
    return { connectionIssue:this.connectionIssue, snapshotFailed:this.snapshotFailed, storageFailed:this.storageFailed };
  }

  get lastLiveUpdate() { return this.latestSocketFixAt; }

  constructor(private readonly connections: Connections, private readonly provider: WegaGps) {}

  get state() {
    if (!this.provider.enabled) return 'disabled';
    return this.socket?.readyState === WebSocket.OPEN ? 'connected' : 'connecting';
  }

  onModuleInit() { if (this.provider.enabled) void this.connect(); }
  onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.retry);
    clearInterval(this.heartbeat);
    this.socket?.terminate();
  }

  invalidateMappings() { this.refreshedAt = 0; }

  unlinkedTrackers(linked: ReadonlySet<string>) {
    return [...this.trackers.values()].filter(({ id }) => !linked.has(id)).map((tracker) => {
      const fix = this.latestFixes.get(tracker.id);
      const stale = fix ? Date.now() - Date.parse(fix.at) > 120_000 : null;
      return {
        id: tracker.id,
        name: tracker.name ?? tracker.id,
        deviceStatus: tracker.status ?? null,
        lastContact: tracker.lastUpdate ?? null,
        stale,
        currentIgnition: currentIgnition(fix, tracker.status),
        position: fix ? { lat: fix.lat, lng: fix.lng, at: fix.at, speed: fix.speed,
          heading: fix.heading, ignition: fix.ignition, geofenceIds: fix.geofenceIds, deviceTime:fix.deviceTime, serverTime:fix.serverTime, sensors: {
            batteryLevel: fix.sensors.batteryLevel, charge: fix.sensors.charge, rssi: fix.sensors.rssi, power: fix.sensors.power,
          } } : null,
      };
    });
  }

  trackerHealth() {
    return [...this.trackers.values()].map(({ id, name, model, category, status, lastUpdate, disabled }) => {
      const fix = this.latestFixes.get(id);
      return { id, name, model, category, disabled, status, lastContact: lastUpdate, fixAt: fix?.at,
        batteryLevel: fix?.sensors.batteryLevel, charging: fix?.sensors.charge, signal: fix?.sensors.rssi, network: fix?.network,
        channels: { io1:fix?.sensors.io1,io2:fix?.sensors.io2,io3:fix?.sensors.io3,io4:fix?.sensors.io4,io5:fix?.sensors.io5 } };
    });
  }

  private reconnect() {
    if (this.stopped) return;
    const delay = Math.min(120_000, 5000 * 2 ** Math.min(this.failures++, 5));
    this.retry = setTimeout(() => void this.connect(), delay).unref();
  }

  private async connect() {
    try {
      const { url, cookie } = await this.provider.socketCredentials();
      if (this.stopped) return;
      this.socket = new WebSocket(url, { headers: { Cookie: cookie }, maxPayload: 4_000_000, handshakeTimeout: 8000 });
      this.socket.on('open', () => {
        this.alive = true;
        this.connectionIssue = null;
        this.heartbeat = setInterval(() => {
          if (!this.alive) return this.socket?.terminate();
          this.alive = false;
          this.socket?.ping();
        }, 30_000).unref();
        void this.bootstrap();
      });
      this.socket.on('pong', () => { this.alive = true; this.failures = 0; });
      this.socket.on('message', (frame) => {
        try {
          const data = JSON.parse(frame.toString()) as { positions?: unknown; devices?: unknown };
          this.enqueue(positions(data?.positions), devices(data?.devices), true);
        } catch { this.logger.warn('Ignored an invalid WegaGPS frame.'); }
      });
      this.socket.on('error', () => this.logger.warn('WegaGPS socket unavailable; reconnecting.'));
      this.socket.on('close', () => { clearInterval(this.heartbeat); if (!this.stopped) this.connectionIssue = 'connection'; this.reconnect(); });
    } catch (error) {
      this.connectionIssue = error instanceof WegaGpsSessionError ? 'credentials' : 'connection';
      this.logger.warn('WegaGPS session unavailable; reconnecting.');
      this.reconnect();
    }
  }

  private async bootstrap() {
    try {
      const [fixes, trackers] = await Promise.all([this.provider.latest(), this.provider.listDevices()]);
      if (this.stopped) return;
      this.enqueue(fixes,trackers);
      const missing = trackers.filter(({ id, positionId }) => positionId && !this.latestFixes.has(id)).slice(0,1000);
      const positionIds = missing.flatMap(({ positionId }) => positionId ? [positionId] : []);
      if (positionIds.length) {
        const allowed = new Map(missing.map(({ id, positionId }) => [id, positionId]));
        const lastKnown = await this.provider.lastKnown(positionIds);
        if (this.stopped) return;
        const matched = lastKnown.filter((point) => point.id && allowed.get(point.deviceId) === point.id);
        for (const { deviceId, valid, lat, lng, at } of matched) {
          if (!valid && Date.parse(at) <= Date.now()+60_000 &&
              (this.unverifiedLocations.get(deviceId)?.at ?? '') < at &&
              (this.unverifiedLocations.size < 4000 || this.unverifiedLocations.has(deviceId))) {
            this.unverifiedLocations.set(deviceId, { lat, lng, at });
          }
        }
        this.enqueue(matched.filter(({ valid }) => valid),[]);
      }
      this.snapshotFailed = false;
    } catch { this.snapshotFailed = true; this.logger.warn('Could not initialize WegaGPS snapshots.'); }
  }

  private enqueue(fixes: Fix[], trackers: ReturnType<typeof devices>, live = false) {
    for (const point of fixes) {
      if (Date.parse(point.at) > Date.now()+60_000) continue;
      const previous = this.latestFixes.get(point.deviceId);
      const newer = !previous || previous.at < point.at ||
        (previous.at === point.at && observationTime(previous) < observationTime(point));
      if ((this.latestFixes.size < 4000 || previous) && newer) {
        this.latestFixes.set(point.deviceId, point);
        if (live) this.latestSocketFixAt = new Date().toISOString();
      }
      if (this.fixes.size >= 4000 && !this.fixes.has(point.deviceId)) continue;
      if ((this.fixes.get(point.deviceId)?.at ?? '') < point.at) this.fixes.set(point.deviceId, point);
    }
    for (const tracker of trackers) {
      if (this.trackers.size < 4000 || this.trackers.has(tracker.id)) {
        const previous = this.trackers.get(tracker.id);
        this.trackers.set(tracker.id, { ...previous, ...tracker });
      }
      if (tracker.status && (this.statuses.size < 4000 || this.statuses.has(tracker.id))) this.statuses.set(tracker.id,tracker.status);
    }
    if (!this.draining) void this.drain();
  }

  private async drain() {
    this.draining = true;
    try {
      while (!this.stopped && (this.fixes.size || this.statuses.size)) {
        if (Date.now() - this.refreshedAt > 30_000) {
          const [rows] = await this.connections.mysql.execute<(RowDataPacket & { device_id: string })[]>(
            'SELECT device_id FROM fleet_gps_assignments WHERE unlinked_at IS NULL');
          this.known = new Set(rows.map((row) => row.device_id));
          this.refreshedAt = Date.now();
        }
        const fixes = [...this.fixes.values()];
        const statuses = [...this.statuses];
        this.fixes.clear();
        this.statuses.clear();
        for (const fix of fixes) if (this.known.has(fix.deviceId)) await this.persist(fix);
        for (const [device, status] of statuses) if (this.known.has(device)) {
          await this.connections.mysql.execute('UPDATE fleet_gps_assignments SET device_status=? WHERE active_device=?', [status,device]);
        }
      }
      this.storageFailed = false;
    } catch {
      this.storageFailed = true;
      this.fixes.clear();
      this.statuses.clear();
      this.logger.warn('Could not store the latest WegaGPS positions.');
    } finally { this.draining = false; }
  }

  private async persist(fix: Fix) {
    const at = sqlDate(fix.at);
    if (Date.parse(fix.at) > Date.now()+60_000) return;
    const counter = fix.sensors.totalDistance ?? null;
    // Advance only on a newer fix and only accumulate positive counter deltas.
    if (counter !== null) {
      await this.connections.mysql.execute(
        `UPDATE fleet_gps_assignments SET gained_meters=gained_meters+GREATEST(0,?-COALESCE(last_counter_m,?)),
         last_counter_m=?,counter_fix=? WHERE active_device=? AND linked_at<=? AND (counter_fix IS NULL OR counter_fix<?)`,
        [counter,counter,counter,at,fix.deviceId,at,at]);
    }
    await this.connections.mysql.execute(
      `UPDATE fleet_gps_assignments SET last_position=?,last_fix=? WHERE active_device=? AND linked_at<=?
       AND (last_fix IS NULL OR last_fix<?)`, [JSON.stringify(fix),at,fix.deviceId,at,at]);
  }
}
