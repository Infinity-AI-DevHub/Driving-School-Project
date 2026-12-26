import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import { expenseEvidence } from '../finance/expense-evidence';
import { vehicleAtBranch } from './branch-availability';
import type { FuelInput, MaintenanceInput, MaintenanceUpdate, VehicleInput } from './contracts';

type VehicleRow = RowDataPacket & { id: string; fuelType: VehicleInput['fuelType']; startingOdometer: number };
type MaintenanceRow = RowDataPacket & { status: 'Scheduled' | MaintenanceUpdate['status'] };

const vehicleColumns = `v.id, v.registration_plate AS plate, v.make, v.model, v.vehicle_class AS vehicleClass,
                         v.fuel_type AS fuelType, v.starting_odometer AS startingOdometer, v.branch_id AS homeBranch,
                         (SELECT GROUP_CONCAT(fb.branch_id ORDER BY fb.branch_id) FROM fleet_vehicle_branches fb WHERE fb.vehicle_id=v.id) AS assignedBranches`;

@Injectable()
export class FleetRepository {
  constructor(private readonly connections: Connections) {}

  async list(branchId: string | null) {
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(
      `SELECT ${vehicleColumns},
        COALESCE(g.baseline_km + g.gained_meters/1000,GREATEST(v.starting_odometer,
          COALESCE((SELECT MAX(f.odometer) FROM fleet_fuel f WHERE f.vehicle_id = v.id), 0),
          COALESCE((SELECT MAX(m.odometer) FROM fleet_maintenance m WHERE m.vehicle_id = v.id AND m.status = 'Completed'), 0)
        )) AS currentOdometer,
        IF(g.id IS NULL,'Recorded','WegaGPS') AS odometerSource,
        EXISTS(SELECT 1 FROM fleet_maintenance m WHERE m.vehicle_id = v.id AND m.status = 'In service') AS inService,
        (SELECT DATE_FORMAT(MIN(m.due_date), '%Y-%m-%d') FROM fleet_maintenance m
          WHERE m.vehicle_id = v.id AND m.status IN ('Scheduled', 'In service')) AS nextServiceOn
       FROM fleet_vehicles v LEFT JOIN fleet_gps_assignments g ON g.id=(
         SELECT MAX(id) FROM fleet_gps_assignments WHERE vehicle_id=v.id AND counter_fix IS NOT NULL
       ) WHERE ${branchId === null ? 'v.branch_id IS NULL' : vehicleAtBranch('v','?')} AND v.archived_at IS NULL ORDER BY v.registration_plate, v.id`,
      branchId === null ? [] : [branchId],
    );
    return rows.map((row) => ({ ...row, branchIds:row.homeBranch ? [row.homeBranch] : String(row.assignedBranches ?? '').split(',').filter(Boolean), currentOdometer: row.currentOdometer == null ? null : Number(row.currentOdometer) }));
  }

  private async validateBranches(db: Pick<PoolConnection,'execute'>, ids: string[]) {
    for (const id of ids) {
      const [[branch]] = await db.execute<RowDataPacket[]>('SELECT id FROM branches WHERE id=?',[id]);
      if (!branch) throw new NotFoundException('Branch not found');
    }
  }

  private async saveAssignments(db: Pick<PoolConnection,'execute'>, vehicle: string, ids: string[]) {
    await db.execute('DELETE FROM fleet_vehicle_branches WHERE vehicle_id=?',[vehicle]);
    if (ids.length > 1) for (const id of ids) {
      await db.execute('INSERT INTO fleet_vehicle_branches(vehicle_id,branch_id) VALUES (?,?)',[vehicle,id]);
    }
  }

  async create(branchId: string | null, actor: string, input: VehicleInput, db?: Pick<PoolConnection, 'execute'>): Promise<{ id:string }> {
    if (!db) {
      const connection = await this.connections.mysql.getConnection();
      try {
        await connection.beginTransaction();
        const result = await this.create(branchId,actor,input,connection);
        await connection.commit();
        return result;
      } catch(error) { await connection.rollback();throw error; }
      finally { connection.release(); }
    }
    const ids = input.branchIds ?? (branchId ? [branchId] : []);
    const home = ids.length===1 ? ids[0] : null;
    await this.validateBranches(db,ids);
    try {
      await db.execute(
        `INSERT INTO fleet_vehicles
          (id, branch_id, registration_plate, plate_key, make, model, vehicle_class, fuel_type, starting_odometer, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
        [input.id, home, input.plate, input.plate.replace(/[ -]/g, ''), input.make, input.model, input.vehicleClass, input.fuelType, input.startingOdometer, actor],
      );
      await this.saveAssignments(db,input.id,ids);
      await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at,details) VALUES (?,'fleet.vehicle_registered',?,UTC_TIMESTAMP(),?)",[actor,input.id,JSON.stringify({plate:input.plate,branch:home,branchIds:ids})]);
    } catch (error) {
      this.rethrowDuplicate(error, 'A vehicle with this plate is already registered, or this request was already saved.');
    }
    return { id: input.id };
  }

  async edit(currentBranch: string | null, branch: string | null, actor: string, input: VehicleInput) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [[current]] = await db.execute<RowDataPacket[]>(
        `SELECT v.branch_id AS branch,v.registration_plate AS plate,v.make,v.model,v.vehicle_class AS vehicleClass,v.fuel_type AS fuelType,v.starting_odometer AS startingOdometer FROM fleet_vehicles v WHERE v.id=? AND ${currentBranch===null ? 'v.branch_id IS NULL' : vehicleAtBranch('v','?')} AND v.archived_at IS NULL FOR UPDATE`, [input.id,...(currentBranch ? [currentBranch] : [])]);
      if (!current) throw new NotFoundException('Vehicle not found');
      const [assignments] = await db.execute<RowDataPacket[]>('SELECT branch_id AS id FROM fleet_vehicle_branches WHERE vehicle_id=? ORDER BY branch_id',[input.id]);
      const beforeIds: string[] = current.branch ? [current.branch] : assignments.map(row=>row.id);
      const ids = input.branchIds ?? (branch===current.branch ? beforeIds : branch ? [branch] : []);
      branch = ids.length===1 ? ids[0] : null;
      await this.validateBranches(db,ids);
      if (JSON.stringify([...beforeIds].sort()) !== JSON.stringify([...ids].sort()) || current.vehicleClass !== input.vehicleClass) {
        const [[active]] = await db.execute<RowDataPacket[]>(`SELECT id FROM vehicle_handovers WHERE vehicle_id=? AND returned_at IS NULL
          AND (released_at IS NOT NULL OR requested_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR) LIMIT 1`, [input.id]);
        if (active) throw new ConflictException('Return the vehicle before changing its branch or class.');
        const [[incompatible]]=await db.execute<RowDataPacket[]>(`SELECT b.id FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
          WHERE b.vehicle_id=? AND b.completed_at IS NULL AND s.cancelled_at IS NULL
          AND (b.started_at IS NOT NULL OR s.starts_at>=UTC_TIMESTAMP()) AND (${ids.length ? `s.branch_id NOT IN (${ids.map(()=>'?').join(',')}) OR ` : ''}b.class_code<>?) LIMIT 1`,
          [input.id,...ids,input.vehicleClass]);
        if(incompatible) throw new ConflictException('Resolve the incompatible active or upcoming lesson before changing this vehicle.');
      }
      await db.execute(`UPDATE fleet_vehicles SET branch_id=?, registration_plate=?, plate_key=?, make=?, model=?,
        vehicle_class=?, fuel_type=?, starting_odometer=? WHERE id=?`,
      [branch,input.plate,input.plate.replace(/[ -]/g,''),input.make,input.model,input.vehicleClass,input.fuelType,input.startingOdometer,input.id]);
      await this.saveAssignments(db,input.id,ids);
      await db.execute(`UPDATE fleet_gps_assignments SET baseline_km=IF(baseline_km IS NULL,?,baseline_km+?)
        WHERE vehicle_id=? AND (baseline_km IS NULL OR active_vehicle IS NOT NULL)`,
      [input.startingOdometer,input.startingOdometer - (current.startingOdometer ?? input.startingOdometer),input.id]);
      await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at,details) VALUES (?,'fleet.vehicle_details_updated',?,UTC_TIMESTAMP(),?)",
        [actor,input.id,JSON.stringify({ plate:input.plate, before:{...current,branchIds:beforeIds}, after:{ ...input, branch, branchIds:ids } })]);
      await db.commit();
      return { id:input.id };
    } catch (error) {
      await db.rollback();
      this.rethrowDuplicate(error,'A vehicle with this plate is already registered.');
    } finally { db.release(); }
  }

  async remove(branchId: string | null, vehicleId: string, actor: string) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [[vehicle]] = await db.execute<RowDataPacket[]>(
        `SELECT registration_plate AS plate, archived_at AS archivedAt FROM fleet_vehicles v WHERE id=? AND ${branchId===null ? 'v.branch_id IS NULL' : vehicleAtBranch('v','?')} FOR UPDATE`,
        [vehicleId,...(branchId ? [branchId] : [])]);
      if (!vehicle) throw new NotFoundException('Vehicle not found');
      if (vehicle.archivedAt) { await db.commit(); return { id: vehicleId }; }
      const [[handover]] = await db.execute<RowDataPacket[]>(`SELECT id FROM vehicle_handovers WHERE vehicle_id=? AND returned_at IS NULL
        AND (released_at IS NOT NULL OR requested_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR) LIMIT 1`, [vehicleId]);
      if (handover) throw new ConflictException('Resolve the active vehicle handover before deleting this vehicle.');
      const [[booking]] = await db.execute<RowDataPacket[]>(`SELECT b.id FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
        WHERE b.vehicle_id=? AND b.completed_at IS NULL AND s.cancelled_at IS NULL
        AND (b.started_at IS NOT NULL OR s.starts_at>=UTC_TIMESTAMP()-INTERVAL 1 HOUR) LIMIT 1`, [vehicleId]);
      if (booking) throw new ConflictException('Resolve active or upcoming lessons before deleting this vehicle.');
      const [[maintenance]] = await db.execute<RowDataPacket[]>(`SELECT id FROM fleet_maintenance WHERE vehicle_id=? AND status IN ('Scheduled','In service') LIMIT 1`, [vehicleId]);
      if (maintenance) throw new ConflictException('Complete or cancel outstanding maintenance before deleting this vehicle.');
      const [[tracker]] = await db.execute<RowDataPacket[]>('SELECT device_id AS device FROM fleet_gps_assignments WHERE active_vehicle=? FOR UPDATE', [vehicleId]);
      await db.execute('UPDATE fleet_gps_assignments SET unlinked_at=UTC_TIMESTAMP(3) WHERE active_vehicle=?', [vehicleId]);
      await db.execute('UPDATE fleet_vehicles SET archived_at=UTC_TIMESTAMP(3) WHERE id=?', [vehicleId]);
      await db.execute(`INSERT INTO staff_audit (actor_id,action,target_id,occurred_at,details) VALUES (?,'fleet.vehicle_deleted',?,UTC_TIMESTAMP(),?)`,
        [actor,vehicleId,JSON.stringify({plate:vehicle.plate,branch:branchId,previousTracker:tracker?.device??null})]);
      await db.commit();
      return { id: vehicleId };
    } catch (error) {
      await db.rollback();
      throw error;
    } finally { db.release(); }
  }

  async history(branchId: string, vehicleId: string) {
    const vehicle = await this.vehicle(this.connections.mysql, branchId, vehicleId, false);
    const [[maintenance], [fuel], [totals]] = await Promise.all([
      this.connections.mysql.execute<RowDataPacket[]>(
        `SELECT id, kind, description, DATE_FORMAT(due_date, '%Y-%m-%d') AS dueDate, status,
         DATE_FORMAT(completed_on, '%Y-%m-%d') AS completedOn, odometer, cost, receipt_reference AS receiptReference
         FROM fleet_maintenance WHERE vehicle_id = ? ORDER BY due_date DESC, created_at DESC, id DESC`, [vehicleId],
      ),
      this.connections.mysql.execute<RowDataPacket[]>(
        `SELECT id, DATE_FORMAT(filled_on, '%Y-%m-%d') AS filledOn, odometer, litres, total_cost AS totalCost,
         notes, receipt_reference AS receiptReference FROM fleet_fuel WHERE vehicle_id = ?
         ORDER BY filled_on DESC, created_at DESC, id DESC`, [vehicleId],
      ),
      this.connections.mysql.execute<RowDataPacket[]>(
        'SELECT COALESCE(SUM(litres), 0) AS litres, COALESCE(SUM(total_cost), 0) AS fuelCost FROM fleet_fuel WHERE vehicle_id = ?', [vehicleId],
      ),
    ]);
    return { vehicle, maintenance, fuel, totals: totals[0] };
  }

  async addMaintenance(branchId: string, vehicleId: string, actor: string, input: MaintenanceInput) {
    return this.withVehicle(branchId, vehicleId, async (db) => {
      try {
        await db.execute(
          `INSERT INTO fleet_maintenance (id, vehicle_id, kind, description, due_date, status, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, 'Scheduled', ?, UTC_TIMESTAMP())`,
          [input.id, vehicleId, input.kind, input.description, input.dueDate, actor],
        );
      } catch (error) {
        this.rethrowDuplicate(error, 'This maintenance entry was already saved.');
      }
      return { id: input.id };
    });
  }

  async updateMaintenance(branchId: string, vehicleId: string, entryId: string, actor: string, update: MaintenanceUpdate) {
    return this.withVehicle(branchId, vehicleId, async (db, vehicle) => {
      const [rows] = await db.execute<MaintenanceRow[]>(
        'SELECT status FROM fleet_maintenance WHERE id = ? AND vehicle_id = ?', [entryId, vehicleId],
      );
      const current = rows[0];
      if (!current) throw new NotFoundException('Maintenance entry not found');
      if (current.status === 'Completed' || current.status === 'Cancelled' ||
          (current.status === 'In service' && update.status === 'In service')) {
        throw new ConflictException('This maintenance entry has already changed. Reload the vehicle.');
      }
      const completion = update.status === 'Completed' ? update : null;
      if (completion?.odometer !== undefined && completion.odometer < vehicle.startingOdometer) {
        throw new BadRequestException('Odometer cannot be below the vehicle’s opening reading');
      }
      const receipt=completion?.receipt ? await expenseEvidence(completion.receipt) : null;
      await db.execute(
        `UPDATE fleet_maintenance SET status = ?, completed_on = ?, odometer = ?, cost = ?, receipt_reference = ?, finance_branch_id = ?, receipt_jpeg = ?
         WHERE id = ? AND vehicle_id = ?`,
        [update.status, completion?.completedOn ?? null, completion?.odometer ?? null, completion?.cost ?? null,
          completion?.receiptReference ?? null, completion ? branchId : null, receipt, entryId, vehicleId],
      );
      await db.execute(
        `INSERT INTO staff_audit (actor_id, action, target_id, occurred_at) VALUES (?, ?, ?, UTC_TIMESTAMP())`,
        [actor, `maintenance.${update.status.toLowerCase().replace(' ', '_')}`, entryId],
      );
      return { id: entryId, status: update.status };
    });
  }

  async addFuel(branchId: string, vehicleId: string, actor: string, input: FuelInput) {
    return this.withVehicle(branchId, vehicleId, async (db, vehicle) => {
      if (vehicle.fuelType === 'Electric') throw new BadRequestException('Fuel in litres is unavailable for electric vehicles');
      if (input.odometer < vehicle.startingOdometer) throw new BadRequestException('Odometer cannot be below the vehicle’s opening reading');
      const receipt=await expenseEvidence(input.receipt);
      try {
        await db.execute(
          `INSERT INTO fleet_fuel (id, vehicle_id, filled_on, odometer, litres, total_cost, notes, receipt_reference, created_by, created_at, finance_branch_id, receipt_jpeg)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?, ?)`,
          [input.id, vehicleId, input.filledOn, input.odometer, input.litres, input.totalCost,
            input.notes ?? null, input.receiptReference ?? null, actor, branchId, receipt],
        );
      } catch (error) {
        this.rethrowDuplicate(error, 'This fuel entry was already saved.');
      }
      return { id: input.id };
    });
  }

  private async vehicle(db: Pick<PoolConnection, 'execute'>, branchId: string, vehicleId: string, lock: boolean) {
    const [rows] = await db.execute<VehicleRow[]>(
      `SELECT ${vehicleColumns} FROM fleet_vehicles v WHERE ${vehicleAtBranch('v','?')} AND v.id = ? AND v.archived_at IS NULL ${lock ? 'FOR UPDATE' : ''}`,
      [branchId, vehicleId],
    );
    const vehicle = rows[0];
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    return vehicle;
  }

  private async withVehicle<T>(branchId: string, vehicleId: string, work: (db: PoolConnection, vehicle: VehicleRow) => Promise<T>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const vehicle = await this.vehicle(db, branchId, vehicleId, true);
      const result = await work(db, vehicle);
      await db.commit();
      return result;
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  private rethrowDuplicate(error: unknown, message: string): never {
    if ((error as { code?: string } | null)?.code === 'ER_DUP_ENTRY') throw new ConflictException(message);
    throw error;
  }
}
