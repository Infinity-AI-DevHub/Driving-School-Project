export type Zone = { id: string; name: string; boundary: [number, number][] | null };
export type Fix = { lat: number; lng: number; at: string; speed: number | null };
export type Position = Fix & { verified?: boolean; heading: number | null; ignition: boolean | null; address?: string | null; altitude?: number | null;
  accuracy?: number | null; protocol?: string | null; geofenceIds?: string[]; deviceTime?: string | null; serverTime?: string | null;
  sensors: Record<string, string | number | boolean | null> };
export type Vehicle = { id: string; plate: string; branch: string | null; branchName: string; make: string | null; model: string | null; classCode: string | null;
  startingOdometer: number | null; odometer: number | null; deviceId?: string | null; linked: boolean; deviceStatus: string | null; stale: boolean | null; currentIgnition: boolean | null; position: Position | null };
export type Activity = { lat?: number | null; lon?: number | null; startTime: string; endTime: string; address?: string; startAddress?: string; endAddress?: string; distance?: number;
  duration?: number; spentFuel?: number; engineHours?: number; averageSpeed?: number; maxSpeed?: number };
export type Report = { state: 'disabled' | 'unlinked' | 'empty' | 'ready' | 'unrecorded'; from: string; to: string; route?: Fix[][];
  unavailable?: string[]; providerMetricWarning?: boolean; detailLimit?: number; minimumSpeed?: number | null; averageSpeed?: number | null; maximumSpeed?: number | null; distanceMeters?: number | null;
  fuelLitres?: number | null; engineMilliseconds?: number | null; samples?: number; tripMinutes?: number | null; stopMinutes?: number | null; tripCount?: number; stopCount?: number; eventCount?: number;
  trips?: Activity[]; stops?: Activity[]; events?: { type: string; eventTime: string; geofenceId?: string | null; maintenanceId?: string | null; attributes?: { alarm?: string; overspeed?: number; speedLimit?: number } | null; position?: Fix | null }[];
  visits?: { geofenceId: string; startTime: string; endTime: string }[]; visitsUnavailable?: boolean; latestRouteFix?: Position };
export const formatTime = (value: string, showSeconds = false) => new Intl.DateTimeFormat('en-LK', { dateStyle: 'medium', timeStyle: showSeconds ? 'medium' : 'short', timeZone: 'Asia/Colombo' }).format(new Date(value));
export const formatMetric = (value: number | null | undefined, unit: string) => value == null ? '—' : `${new Intl.NumberFormat('en-LK', { maximumFractionDigits: 1 }).format(value)} ${unit}`;

export type HistoryPin = { kind: 'stop' | 'event'; point: Fix; title: string; detail?: string };

export function mapHistory(report: Report | undefined, stopLabel: string, eventType = ''): HistoryPin[] {
  const stops = (report?.stops ?? []).flatMap(({ lat, lon, startTime, endTime, address }): HistoryPin[] => {
    if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon) ||
        Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return [];
    const minutes = (Date.parse(endTime) - Date.parse(startTime)) / 60000;
    const duration = Number.isFinite(minutes) && minutes >= 0 ? formatMetric(minutes, 'min') : '';
    return [{ kind: 'stop', point: { lat, lng: lon, at: startTime, speed: 0 }, title: stopLabel,
      detail: [duration, address].filter(Boolean).join(' · ') }];
  });
  const events = (report?.events ?? []).flatMap(({ type, position, eventTime, attributes }): HistoryPin[] =>
    position && (!eventType || type === eventType) ? [{ kind: 'event', point: { ...position, at: eventTime },
      title: type, detail: attributes?.alarm }] : []);
  return [...stops, ...events];
}
