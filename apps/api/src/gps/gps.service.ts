import { vehicleAtBranch, vehicleBranchScope } from '../fleet/branch-availability';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import type { StaffIdentity } from '../staff/repository';
import type { VehicleInput } from '../fleet/contracts';
import type { FleetRepository } from '../fleet/repository';
import { GpsStream } from './gps-stream';
import { currentIgnition, type Fix, speedKmh, WegaGps } from './wegagps';

const dateColumn = (field: string) => `DATE_FORMAT(${field},'%Y-%m-%dT%H:%i:%s.%fZ')`;
const iso = (date: string) => new Date(date).toISOString();
const sampleLimit = 2400;

async function inBatches<T, R>(items: T[], maximum: number, work: (item: T) => Promise<R>) {
  const results: R[] = [];
  for (let index = 0; index < items.length; index += maximum) {
    results.push(...await Promise.all(items.slice(index,index + maximum).map(work)));
  }
  return results;
}

type Vehicle = RowDataPacket & { id: string; plate: string; branch: string | null; branchName: string; make: string | null; model: string | null; classCode: string | null;
  startingOdometer: number | null; deviceId: string | null; deviceStatus: string | null; counterAt: string | null; odometer: string | null; position: Fix | null };
type Window = RowDataPacket & { deviceId: string; linked: string; unlinked: string | null };
type Lesson = RowDataPacket & { id: string; vehicleId: string; plate: string; branch: string; branchName: string;
  classCode: string; instructor: string; instructorId: string; student: string; learnerId: string; started: string; ended: string };
const lessonFrom = `FROM training_bookings bk JOIN training_slots s ON s.id=bk.slot_id
 JOIN fleet_vehicles v ON v.id=bk.vehicle_id JOIN branches b ON b.id=s.branch_id
 JOIN learner_registrations r ON r.id=bk.registration_id JOIN staff_accounts a ON a.id=s.instructor_id`;
const lessonFields = `bk.id,bk.vehicle_id AS vehicleId,v.registration_plate AS plate,s.branch_id AS branch,b.name AS branchName,bk.class_code AS classCode,
 a.display_name AS instructor,s.instructor_id AS instructorId,r.full_name AS student,CAST(r.id AS CHAR) AS learnerId,
 ${dateColumn('bk.started_at')} AS started,${dateColumn('bk.completed_at')} AS ended`;

@Injectable()
export class FleetGps {
  constructor(private readonly connections: Connections, private readonly provider: WegaGps, private readonly stream: GpsStream) {}

  private fleetScope(actor: StaffIdentity, branch?: string) {
    if (actor.role === 'owner') return;
    if (actor.role === 'instructor' || (branch && !actor.branchIds.includes(branch))) {
      throw new ForbiddenException('This fleet is outside your access.');
    }
  }

  async fleet(actor: StaffIdentity, branch?: string, vehicle?: string) {
    this.fleetScope(actor,branch);
    if (actor.role !== 'owner' && !actor.branchIds.length) return { state: this.stream.state, vehicles: [] };
    const scope = branch ? [branch] : actor.role === 'owner' ? [] : actor.branchIds;
    const [rows] = await this.connections.mysql.execute<Vehicle[]>(
      `SELECT v.id,v.registration_plate AS plate,v.branch_id AS branch,COALESCE(b.name,(SELECT GROUP_CONCAT(br.name ORDER BY br.name SEPARATOR ', ') FROM fleet_vehicle_branches fb JOIN branches br ON br.id=fb.branch_id WHERE fb.vehicle_id=v.id),IF(v.make IS NOT NULL AND v.model IS NOT NULL AND v.vehicle_class IS NOT NULL AND v.fuel_type IS NOT NULL AND v.starting_odometer IS NOT NULL,'All branches','Unassigned')) AS branchName,v.make,v.model,v.vehicle_class AS classCode,
       v.starting_odometer AS startingOdometer,g.device_id AS deviceId,g.device_status AS deviceStatus,
       ${dateColumn('meter.counter_fix')} AS counterAt,meter.baseline_km+meter.gained_meters/1000 AS odometer,g.last_position AS position
       FROM fleet_vehicles v LEFT JOIN branches b ON b.id=v.branch_id LEFT JOIN fleet_gps_assignments g ON g.active_vehicle=v.id
       LEFT JOIN fleet_gps_assignments meter ON meter.id=(
         SELECT MAX(id) FROM fleet_gps_assignments WHERE vehicle_id=v.id AND counter_fix IS NOT NULL
       )
       WHERE v.archived_at IS NULL ${scope.length ? `AND ${vehicleBranchScope('v',`fleet_scope.id IN (${scope.map(() => '?').join(',')})`)}` : ''}
       ${vehicle ? 'AND v.id=?' : ''} ORDER BY b.name,v.registration_plate`, [...scope,...(vehicle ? [vehicle] : [])]);
    const unlinkedTrackers = actor.role === 'owner' && !branch && !vehicle && this.provider.enabled
      ? this.stream.unlinkedTrackers(new Set(rows.flatMap(({ deviceId }) => deviceId ? [deviceId] : [])))
      : [];
    return { state: this.stream.state, diagnostics: actor.role === 'owner' ? this.stream.diagnostics : undefined, lastLiveUpdate: actor.role === 'owner' && !branch ? this.stream.lastLiveUpdate : undefined, unlinkedTrackers, vehicles: rows.map((row) => {
      const stored: Fix | null = typeof row.position === 'string' ? JSON.parse(row.position) : row.position;
      const position = stored && row.deviceId ? this.stream.latestReadingForFix(row.deviceId, stored) : stored;
      const fallback = !position && row.deviceId ? this.stream.unverifiedLocation(row.deviceId) : undefined;
      const stale = position ? Date.now()-Date.parse(position.at)>120_000 : fallback ? true : null;
      return {
        ...row, odometer: row.counterAt && row.odometer !== null ? Number(row.odometer) : null,
        deviceId: actor.role === 'owner' ? row.deviceId : undefined, linked: row.deviceId !== null,
        position: position ? { ...position, deviceId: undefined } : fallback ?
          { ...fallback, verified:false, speed:null, heading:null, ignition:null, sensors:{} } : null,
        stale,
        currentIgnition: currentIgnition(position, row.deviceStatus),
      };
    }) };
  }

  async trackers(actor: StaffIdentity) {
    if (actor.role !== 'owner') throw new ForbiddenException('Only owners can view provider device IDs.');
    if (!this.provider.enabled) return { state: 'disabled', items: [] };
    const [devices,[assignments]] = await Promise.all([
      this.provider.listDevices(),
      this.connections.mysql.execute<(RowDataPacket & { device: string; plate: string })[]>(
        'SELECT g.device_id AS device,v.registration_plate AS plate FROM fleet_gps_assignments g JOIN fleet_vehicles v ON v.id=g.active_vehicle'),
    ]);
    const linked = new Map(assignments.map(({ device,plate }) => [device,plate]));
    return { state: 'ready', items: devices.slice(0,1000).map((device) => ({ ...device, linkedPlate: linked.get(device.id) ?? null })) };
  }

  async link(actor: StaffIdentity, vehicle: string, deviceId: string | null, expectedDeviceId?: string | null) {
    if (actor.role !== 'owner') throw new ForbiddenException('Only owners can link trackers.');
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [[car]] = await db.execute<RowDataPacket[]>('SELECT starting_odometer AS opening, registration_plate AS plate FROM fleet_vehicles WHERE id=? AND archived_at IS NULL FOR UPDATE', [vehicle]);
      if (!car) throw new NotFoundException('Vehicle not found.');
      const [[active]] = await db.execute<RowDataPacket[]>('SELECT device_id AS device FROM fleet_gps_assignments WHERE active_vehicle=? FOR UPDATE', [vehicle]);
      if ((active?.device ?? null) !== deviceId) {
        if (expectedDeviceId !== undefined && expectedDeviceId !== (active?.device ?? null)) {
          throw new ConflictException('The vehicle tracker changed. Refresh and review the pairing again.');
        }
        const [[last]] = await db.execute<RowDataPacket[]>('SELECT baseline_km+gained_meters/1000 AS odometer FROM fleet_gps_assignments WHERE vehicle_id=? ORDER BY id DESC LIMIT 1', [vehicle]);
        if (active) await db.execute('UPDATE fleet_gps_assignments SET unlinked_at=UTC_TIMESTAMP(3) WHERE active_vehicle=?', [vehicle]);
        if (deviceId) await db.execute('INSERT INTO fleet_gps_assignments (vehicle_id,device_id,linked_at,baseline_km) VALUES (?,?,UTC_TIMESTAMP(3),?)',
          [vehicle,deviceId,last?.odometer ?? car.opening]);
        await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at,details) VALUES (?,'fleet.gps_mapping_changed',?,UTC_TIMESTAMP(),?)",[actor.id,vehicle,JSON.stringify({ plate:car.plate, previousTracker:active?.device ?? null, tracker:deviceId })]);
      }
      await db.commit();
      this.stream.invalidateMappings();
    } catch (error) {
      await db.rollback();
      if ((error as { code?: string })?.code === 'ER_DUP_ENTRY') throw new ConflictException('This tracker is already linked to another vehicle.');
      throw error;
    } finally { db.release(); }
  }

  async registerTracker(actor: StaffIdentity, branch: string | null, deviceId: string, vehicle: VehicleInput, fleet: FleetRepository) {
    if (actor.role !== 'owner') throw new ForbiddenException('Only owners can register vehicles.');
    const devices = await this.provider.listDevices();
    if (!devices.some((device) => device.id === deviceId && !device.disabled)) {
      throw new NotFoundException('This WegaGPS tracker is unavailable.');
    }

    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await fleet.create(branch, actor.id, vehicle, db);
      await db.execute('INSERT INTO fleet_gps_assignments (vehicle_id,device_id,linked_at,baseline_km) VALUES (?,?,UTC_TIMESTAMP(3),?)',
        [vehicle.id, deviceId, vehicle.startingOdometer]);
      await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at,details) VALUES (?,'fleet.gps_mapping_changed',?,UTC_TIMESTAMP(),?)",
        [actor.id, vehicle.id, JSON.stringify({ plate:vehicle.plate, previousTracker:null, tracker:deviceId })]);
      await db.commit();
      this.stream.invalidateMappings();
      return { id: vehicle.id };
    } catch (error) {
      await db.rollback();
      if ((error as { code?: string })?.code === 'ER_DUP_ENTRY') throw new ConflictException('This tracker is already linked to another vehicle.');
      throw error;
    } finally { db.release(); }
  }

  async vehicleReport(actor: StaffIdentity, id: string, from: string, to: string) {
    const result = await this.fleet(actor,undefined,id);
    if (!result.vehicles.length) throw new NotFoundException('Vehicle not found for this account.');
    return this.visibleReport(await this.report(id,from,to,true), actor.role === 'owner');
  }

  async lessons(actor: StaffIdentity, branch: string | undefined, before: string | undefined) {
    if (actor.role !== 'owner' && actor.role !== 'instructor') throw new ForbiddenException('Lesson telemetry requires owner or assigned instructor access.');
    if (actor.role === 'instructor' && branch && !actor.branchIds.includes(branch)) throw new ForbiddenException('This branch is outside your access.');
    if (actor.role === 'instructor' && !actor.branchIds.length) return { items: [], nextBefore: null };
    const scope = branch ? [branch] : actor.role === 'owner' ? [] : actor.branchIds;
    const [rows] = await this.connections.mysql.execute<Lesson[]>(
      `SELECT ${lessonFields} ${lessonFrom} WHERE bk.completed_at IS NOT NULL
       ${scope.length ? `AND s.branch_id IN (${scope.map(() => '?').join(',')})` : ''}
       ${actor.role === 'instructor' ? 'AND s.instructor_id=?' : ''}
       ${before ? 'AND (bk.completed_at,bk.id)<(SELECT completed_at,id FROM training_bookings WHERE id=?)' : ''}
       ORDER BY bk.completed_at DESC,bk.id DESC LIMIT 31`, [...scope,...(actor.role==='instructor'?[actor.id]:[]),...(before?[before]:[])]);
    return { items: rows.slice(0,30).map(({ id, plate, branchName, classCode, instructor, student, started, ended }) =>
      ({ id, plate, branchName, classCode, instructor, student, started, ended })), nextBefore: rows.length > 30 ? rows[29].id : null };
  }

  async lessonReport(id: string, identity: { staff: StaffIdentity } | { student: string }, periodId?: string, topic?: string) {
    const [[lesson]] = await this.connections.mysql.execute<Lesson[]>(`SELECT ${lessonFields} ${lessonFrom}
      WHERE bk.id=? AND bk.completed_at IS NOT NULL AND bk.started_at IS NOT NULL`, [id]);
    if (!lesson) throw new NotFoundException('Completed lesson not found.');
    const allowed = 'student' in identity ? identity.student === lesson.learnerId : identity.staff.role === 'owner' ||
      (identity.staff.role === 'instructor' && identity.staff.id === lesson.instructorId && identity.staff.branchIds.includes(lesson.branch));
    if (!allowed) throw new ForbiddenException('This lesson is outside your access.');
    const [periods] = await this.connections.mysql.execute<RowDataPacket[]>(`SELECT id,topic,
      ${dateColumn('started_at')} AS started,${dateColumn('ended_at')} AS ended FROM training_driving_periods
      WHERE booking_id=? AND ended_at IS NOT NULL ORDER BY started_at`,[id]);
    const selected = periods.filter(period=>(!periodId||period.id===periodId)&&(!topic||period.topic===topic));
    if ((periodId||topic) && !selected.length) throw new NotFoundException('Driving period not found.');
    if (!selected.length) return {state:'unrecorded',from:iso(lesson.started),to:iso(lesson.ended)};
    const from=iso(selected[0].started),to=iso(selected.at(-1)!.ended);
    if (!this.provider.enabled) return {state:'disabled',from,to};
    const packets = [];
    for (const period of selected) {
      const start=iso(period.started),end=iso(period.ended);
      const windows=await this.reportWindows(lesson.vehicleId,start,end);
      for (const window of windows) {
        const lower=iso(window.linked)>start?iso(window.linked):start;
        const upper=window.unlinked&&iso(window.unlinked)<end?iso(window.unlinked):end;
        if (lower>=upper) continue;
        const packet=await this.provider.report(window.deviceId,lower,upper,false);
        // Individual reports use only timestamped fixes inside the half-open driving interval.
        packets.push({...packet,points:packet.points.filter(point=>point.at>=lower&&point.at<upper),
          summary:undefined,trips:[],stops:[],events:[]});
      }
    }
    if (!packets.length) return {state:'unlinked',from,to};
    const report=this.summarize(packets,from,to,false);
    let distance=0, pairs=0;
    for (const packet of packets) {
      for (let index=1;index<packet.points.length;index++) {
        const a=packet.points[index-1],b=packet.points[index];
        const elapsed=Date.parse(b.at)-Date.parse(a.at);
        if (elapsed<=0||elapsed>600_000) continue;
        const radians=Math.PI/180;
        const h=Math.sin((b.lat-a.lat)*radians/2)**2+Math.cos(a.lat*radians)*Math.cos(b.lat*radians)*Math.sin((b.lng-a.lng)*radians/2)**2;
        distance+=2*6371000*Math.asin(Math.sqrt(Math.min(1,h))); pairs++;
      }
    }
    return {...report,distanceMeters:pairs?distance:null,unavailable:undefined,providerMetricWarning:undefined};
  }

  private visibleReport(report: Awaited<ReturnType<FleetGps['report']>>, owner: boolean) {
    if (owner || !('unavailable' in report)) return report;
    return { ...report, unavailable:undefined, providerMetricWarning:undefined };
  }

  private owner(actor: Pick<StaffIdentity,'role'>) {
    if (actor.role !== 'owner') throw new ForbiddenException('This GPS workspace requires owner access.');
  }

  async importVehicles(actor: StaffIdentity) {
    this.owner(actor);
    const trackers = await this.provider.listDevices();
    const latest = await this.provider.latest();
    const missing = trackers.filter((tracker) => !latest.some((fix) => fix.deviceId === tracker.id));
    const historical = await this.provider.lastKnown(missing.flatMap(({ positionId }) => positionId ? [positionId] : []));
    const fixes = new Map([...historical,...latest].map((fix) => [fix.deviceId,fix]));
    const grouped = new Map<string, typeof trackers>();
    for (const tracker of trackers) {
      const plate = tracker.name?.trim().toUpperCase();
      if (!plate || !/^[A-Z0-9][A-Z0-9 -]{1,22}[A-Z0-9]$/.test(plate)) continue;
      const key = plate.replace(/[ -]/g,'');
      grouped.set(key,[...(grouped.get(key) ?? []),tracker]);
    }
    const result = { created:0, linked:0, ambiguous:[] as string[] };
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      for (const [key, matches] of grouped) {
        const plate = matches[0].name!.trim().toUpperCase();
        const [[existing]] = await db.execute<RowDataPacket[]>('SELECT id,starting_odometer FROM fleet_vehicles WHERE active_plate_key=? FOR UPDATE',[key]);
        if (!existing) {
          const [[deleted]] = await db.execute<RowDataPacket[]>('SELECT id FROM fleet_vehicles WHERE plate_key=? AND archived_at IS NOT NULL LIMIT 1',[key]);
          if (deleted) continue;
        }
        const id = existing?.id ?? randomUUID();
        if (!existing) {
          await db.execute(`INSERT INTO fleet_vehicles (id,registration_plate,plate_key,created_by,created_at)
            VALUES (?,?,?,?,UTC_TIMESTAMP())`,[id,plate,key,actor.id]);
          await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at,details) VALUES (?,'fleet.vehicle_imported',?,UTC_TIMESTAMP(),?)",[actor.id,id,JSON.stringify({ plate })]);
          result.created++;
        }
        if (matches.length > 1) { result.ambiguous.push(plate); continue; }
        const tracker = matches[0];
        if (tracker.disabled) continue;
        const [[active]] = await db.execute<RowDataPacket[]>(
          'SELECT id FROM fleet_gps_assignments WHERE active_device=? OR active_vehicle=? FOR UPDATE',[tracker.id,id]);
        if (active) continue;
        const [[meter]] = await db.execute<RowDataPacket[]>(
          'SELECT baseline_km+gained_meters/1000 AS odometer FROM fleet_gps_assignments WHERE vehicle_id=? ORDER BY id DESC LIMIT 1',[id]);
        const fix = fixes.get(tracker.id);
        const known = fix && Date.parse(fix.at) <= Date.now()+60_000 ? fix : undefined;
        await db.execute(`INSERT INTO fleet_gps_assignments
          (vehicle_id,device_id,linked_at,baseline_km,last_fix,last_position,device_status)
          VALUES (?,?,UTC_TIMESTAMP(3),?,?,?,?)`,
        [id,tracker.id,meter?.odometer ?? existing?.starting_odometer ?? null,
          known?.at.slice(0,23).replace('T',' ') ?? null,known ? JSON.stringify(known) : null,tracker.status ?? null]);
        await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at,details) VALUES (?,'fleet.gps_mapping_changed',?,UTC_TIMESTAMP(),?)",[actor.id,id,JSON.stringify({ plate, previousTracker:null, tracker:tracker.id })]);
        result.linked++;
      }
      await db.commit();
      this.stream.invalidateMappings();
      return result;
    } catch (error) {
      await db.rollback();
      if ((error as { code?:string }).code === 'ER_DUP_ENTRY') throw new ConflictException('Fleet records changed during import. Try again.');
      throw error;
    } finally { db.release(); }
  }

  async zones(actor: StaffIdentity) {
    this.owner(actor);
    return this.provider.enabled ? this.provider.zones() : [];
  }

  trackerHealth(actor: StaffIdentity) {
    this.owner(actor);
    return this.stream.trackerHealth();
  }

  private async authorizeTracker(actor: StaffIdentity, device: string) {
    this.owner(actor);
    if (!(await this.provider.listDevices()).some(({ id }) => id === device)) throw new NotFoundException('WegaGPS tracker not found.');
  }

  async capabilities(actor: StaffIdentity, device: string) {
    await this.authorizeTracker(actor,device);
    const [commands,camera] = await Promise.all([
      this.provider.commandTypes(device).catch(() => null),
      this.provider.cameraStatus(device).catch(() => 'unavailable' as const),
    ]);
    return { commands,camera };
  }

  async trackerReport(actor: StaffIdentity, device: string, from: string, to: string) {
    this.validatePeriod(from,to);
    await this.authorizeTracker(actor,device);
    const packet = await this.provider.report(device,from,to,true);
    const visitResult = await this.provider.visits(device,from,to).catch(() => null);
    return { ...this.summarize([packet],from,to,true), visits: visitResult ?? [], visitsUnavailable: visitResult === null };
  }

  async download(actor: StaffIdentity, device: string, from: string, to: string, format: 'csv' | 'gpx' | 'kml' | 'xlsx') {
    this.validatePeriod(from,to);
    await this.authorizeTracker(actor,device);
    return this.provider.download(device,from,to,format);
  }

  async audit(actor: StaffIdentity, before?: string) {
    this.owner(actor);
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(`
      SELECT CAST(a.id AS CHAR) AS id,a.action,s.display_name AS actor,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(a.details,'$.plate')),v.registration_plate) AS plate,
        DATE_FORMAT(a.occurred_at,'%Y-%m-%dT%H:%i:%sZ') AS at,a.details
      FROM staff_audit a JOIN staff_accounts s ON s.id=a.actor_id
      LEFT JOIN fleet_vehicles v ON v.id=a.target_id
      WHERE a.action IN ('fleet.gps_mapping_changed','fleet.vehicle_imported','fleet.vehicle_details_updated','fleet.vehicle_deleted','fleet.gps_schedule_changed')
        ${before ? 'AND a.id<CAST(? AS UNSIGNED)' : ''}
      ORDER BY a.id DESC LIMIT 31`, before ? [before] : []);
    return { items:rows.slice(0,30), nextBefore:rows.length>30 ? rows[29].id : null };
  }

  async fleetActivity(actor: StaffIdentity, from: string, to: string, branch?: string) {
    this.owner(actor);
    this.validatePeriod(from,to);
    const fleet = await this.fleet(actor,branch);
    const candidates = fleet.vehicles.filter((item) => item.linked);
    const items = await inBatches(candidates.slice(0,20), 3, async (item) => {
      const windows = this.provider.enabled ? await this.reportWindows(item.id,from,to).catch(() => null) : [];
      const reports = [];
      for (const window of windows ?? []) {
        const start = iso(window.linked) > from ? iso(window.linked) : from;
        const stop = window.unlinked && iso(window.unlinked) < to ? iso(window.unlinked) : to;
        if (start < stop) reports.push(await this.provider.activity(window.deviceId,start,stop));
      }
      const sum = (values: (number | null | undefined)[]) => values.some((value) => value != null)
        ? values.reduce<number>((total,value) => total + (value ?? 0),0) : null;
      const state = !this.provider.enabled ? 'disabled' : windows === null ? 'unavailable' : !reports.length ? 'unlinked'
        : !reports.some((report) => report.available) ? 'unavailable'
          : reports.some((report) => report.summary || report.trips?.length || report.stops?.length) ? 'ready' : 'empty';
      return { id:item.id,plate:item.plate,branch:item.branchName,offline:item.deviceStatus==='offline',state,
        distanceMeters:sum(reports.map(({ summary }) => summary?.distance)),
        engineMilliseconds:sum(reports.map(({ summary }) => summary?.engineHours)),
        tripCount:sum(reports.map(({ trips }) => trips?.length)),stopCount:sum(reports.map(({ stops }) => stops?.length)) };
    });
    return { items, from, to, linked: candidates.length, registered: fleet.vehicles.length };
  }

  async trend(actor: Pick<StaffIdentity,'role'>, from: string, to: string, branch?: string) {
    this.owner(actor);
    this.validatePeriod(from,to);
    const [windows] = await this.connections.mysql.execute<(Window & { vehicleId:string })[]>(`
      SELECT g.vehicle_id AS vehicleId,g.device_id AS deviceId,${dateColumn('g.linked_at')} AS linked,${dateColumn('g.unlinked_at')} AS unlinked
      FROM fleet_gps_assignments g JOIN fleet_vehicles v ON v.id=g.vehicle_id
      WHERE g.linked_at < ? AND (g.unlinked_at IS NULL OR g.unlinked_at > ?)
        ${branch ? `AND ${vehicleAtBranch('v','?')}` : ''}
      ORDER BY g.linked_at LIMIT 101`,
    [to.slice(0,23).replace('T',' '),from.slice(0,23).replace('T',' '),...(branch ? [branch] : [])]);
    if (windows.length > 100) throw new BadRequestException('Choose a shorter period or a single branch.');
    const items = [];
    const offset = 330 * 60_000, day = 86_400_000;
    for (let start=Date.parse(from); start<Date.parse(to);) {
      const stop = Math.min(Date.parse(to),(Math.floor((start+offset)/day)+1)*day-offset);
      let distanceMeters:number|null = null, engineMilliseconds:number|null = null, unavailable = 0;
      const reported = new Set<string>(), eligible = new Set<string>();
      await inBatches(windows, 5, async (window) => {
        const first = Math.max(start,Date.parse(window.linked));
        const last = Math.min(stop,window.unlinked ? Date.parse(window.unlinked) : stop);
        if (first >= last) return;
        eligible.add(window.vehicleId);
        try {
          const summary = await this.provider.summary(window.deviceId,new Date(first).toISOString(),new Date(last).toISOString());
          if (summary?.distance != null && summary.distance >= 0) distanceMeters = (distanceMeters ?? 0)+summary.distance;
          if (summary?.engineHours != null && summary.engineHours >= 0) engineMilliseconds = (engineMilliseconds ?? 0)+summary.engineHours;
          if (summary?.distance != null || summary?.engineHours != null) reported.add(window.vehicleId);
        } catch { unavailable++; }
      });
      items.push({ date:new Date(start+offset).toISOString().slice(0,10),distanceMeters,engineMilliseconds,
        reported:reported.size, eligible:eligible.size, unavailable });
      start = stop;
    }
    return { items };
  }

  private validatePeriod(from: string, to: string) {
    const seconds = (Date.parse(to)-Date.parse(from))/1000;
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 7*86400 || Date.parse(to) > Date.now()+60_000) {
      throw new BadRequestException('Select a report period of up to seven days ending at or before now.');
    }
  }

  private async report(id: string, from: string, to: string, detailed: boolean) {
    this.validatePeriod(from,to);
    if (!this.provider.enabled) return { state: 'disabled', from, to };
    const windows = await this.reportWindows(id,from,to);
    if (!windows.length) return { state: 'unlinked', from, to };
    const packets = [];
    for (const window of windows) {
      const start = iso(window.linked) > from ? iso(window.linked) : from;
      const stop = window.unlinked && iso(window.unlinked) < to ? iso(window.unlinked) : to;
      if (start < stop) packets.push(await this.provider.report(window.deviceId,start,stop,true));
    }
    return this.summarize(packets,from,to,detailed);
  }

  private async reportWindows(id: string, from: string, to: string) {
    const [windows] = await this.connections.mysql.execute<Window[]>(
      `SELECT device_id AS deviceId,${dateColumn('linked_at')} AS linked,${dateColumn('unlinked_at')} AS unlinked
       FROM fleet_gps_assignments WHERE vehicle_id=? AND linked_at < ? AND (unlinked_at IS NULL OR unlinked_at > ?)
       ORDER BY linked_at LIMIT 25`, [id,to.slice(0,23).replace('T',' '),from.slice(0,23).replace('T',' ')]);
    if (windows.length >= 25) throw new BadRequestException('Select a shorter period to review tracker changes.');
    return windows;
  }

  private summarize(packets: Awaited<ReturnType<WegaGps['report']>>[], from: string, to: string, detailed: boolean) {
    const points = packets.flatMap((packet) => packet.points);
    const speeds = points.flatMap((point) => point.speed === null ? [] : [point.speed]);
    const summaryRows = packets.flatMap((packet) => packet.summary ? [packet.summary] : []);
    const sum = (field: 'distance' | 'spentFuel' | 'engineHours') => summaryRows.some((row) => row[field] != null)
      ? summaryRows.reduce((total,row) => total+(row[field] ?? 0),0) : null;
    const maxSpeed = speeds.reduce<number | null>((max, value) => Math.max(max ?? 0,value),null);
    // A vehicle report shows WegaGPS's summary. Lesson speed is measured from observed fixes.
    const providerAverage = summaryRows.length === 1 ? speedKmh(summaryRows[0].averageSpeed) : null;
    const sampleAverage = speeds.length ? speeds.reduce((total,value) => total+value,0)/speeds.length : null;
    const maxReported = summaryRows.reduce<number | null>((max,row) => row.maxSpeed == null ? max : Math.max(max ?? 0,speedKmh(row.maxSpeed) ?? 0),null);
    const step = Math.ceil(points.length/sampleLimit) || 1;
    const route = packets.flatMap(({ points: fixes }) => {
      const segments: { lat: number; lng: number; at: string; speed: number | null }[][] = [];
      let current: typeof segments[number] = [];
      for (const [index, fix] of fixes.entries()) {
        if (index && Date.parse(fix.at)-Date.parse(fixes[index-1].at)>600_000) {
          if (current.length) segments.push(current);
          current = [];
        }
        if (index % step === 0 || !current.length || index === fixes.length-1) current.push({ lat: fix.lat,lng: fix.lng,at: fix.at,speed: fix.speed });
      }
      if (current.length) segments.push(current);
      return segments;
    });
    const detail = <T extends { deviceId: string }>(list: T[]) => list.slice(0,250).map((row) => ({ ...row, deviceId: undefined }));
    const trips = packets.flatMap((packet) => packet.trips);
    const stops = packets.flatMap((packet) => packet.stops).map((stop) => detailed ? stop : {
      ...stop, startTime: iso(stop.startTime) < from ? from : stop.startTime,
      endTime: iso(stop.endTime) > to ? to : stop.endTime, engineHours: null, spentFuel: null,
    });
    const byPosition = new Map(points.filter((point) => point.id).map((point) => [point.id, point]));
    const events = packets.flatMap((packet) => packet.events).map(({ positionId, ...event }) => {
      const fix = positionId ? byPosition.get(positionId) : undefined;
      return { type:event.type,eventTime:event.eventTime,
        ...(detailed && { geofenceId:event.geofenceId,maintenanceId:event.maintenanceId,attributes:event.attributes }),
        position: fix ? { lat: fix.lat, lng: fix.lng, at: fix.at, speed: fix.speed } : null };
    });
    const duration = (values: typeof trips) => values.reduce(
      (total, item) => total + Math.max(0, Date.parse(item.endTime)-Date.parse(item.startTime)),0);
    const unavailable = [...new Set(packets.flatMap((packet) => packet.unavailable))];
    return { state: points.length || summaryRows.length || trips.length || stops.length || events.length ? 'ready' : 'empty', from, to, route, samples: points.length,
      unavailable,
      tripMinutes: detailed && !unavailable.includes('trips') ? duration(trips)/60_000 : null,
      stopMinutes: detailed && !unavailable.includes('stops') ? duration(stops)/60_000 : null,
      distanceMeters: sum('distance'), fuelLitres: sum('spentFuel'), engineMilliseconds: sum('engineHours'),
      minimumSpeed: speeds.reduce<number | null>((min,value) => min == null ? value : Math.min(min,value),null),
      averageSpeed: detailed ? providerAverage ?? sampleAverage : sampleAverage ?? providerAverage,
      maximumSpeed: detailed ? maxReported ?? maxSpeed : maxSpeed ?? maxReported,
      providerMetricWarning: trips.some((trip) => (trip.distance ?? 0) < 0 || (trip.averageSpeed ?? 0) < 0),
      detailLimit: 250,
      tripCount: trips.length, stopCount: stops.length, eventCount: events.length,
      trips: detail(trips), stops: detail(stops), events: events.slice(0,250),
      ...(detailed && { latestRouteFix: points.at(-1) && { ...points.at(-1), deviceId: undefined } }),
    };
  }
}
