import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import type { FuelInput, MaintenanceInput, MaintenanceUpdate, VehicleInput } from './contracts';

type VehicleRow = RowDataPacket & { id: string; fuelType: VehicleInput['fuelType']; startingOdometer: number };
type MaintenanceRow = RowDataPacket & { status: 'Scheduled' | MaintenanceUpdate['status'] };

const vehicleColumns = `v.id, v.registration_plate AS plate, v.make, v.model, v.vehicle_class AS vehicleClass,
                         v.fuel_type AS fuelType, v.starting_odometer AS startingOdometer`;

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
       ) WHERE v.branch_id <=> ? ORDER BY v.registration_plate, v.id`,
      [branchId],
    );
    return rows.map((row) => ({ ...row, currentOdometer: row.currentOdometer == null ? null : Number(row.currentOdometer) }));
  }

  async create(branchId: string, actor: string, input: VehicleInput, db: Pick<PoolConnection, 'execute'> = this.connections.mysql) {
    const [branches] = await db.execute<RowDataPacket[]>('SELECT id FROM branches WHERE id = ?', [branchId]);
    if (!branches.length) throw new NotFoundException('Branch not found');
    try {
      await db.execute(
        `INSERT INTO fleet_vehicles
          (id, branch_id, registration_plate, plate_key, make, model, vehicle_class, fuel_type, starting_odometer, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
        [input.id, branchId, input.plate, input.plate.replace(/[ -]/g, ''), input.make, input.model, input.vehicleClass, input.fuelType, input.startingOdometer, actor],
      );
    } catch (error) {
      this.rethrowDuplicate(error, 'A vehicle with this plate is already registered, or this request was already saved.');
    }
    return { id: input.id };
  }

  async edit(currentBranch: string | null, branch: string, actor: string, input: VehicleInput) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [[current]] = await db.execute<RowDataPacket[]>(
        'SELECT branch_id AS branch,registration_plate AS plate,make,model,vehicle_class AS vehicleClass,fuel_type AS fuelType,starting_odometer AS startingOdometer FROM fleet_vehicles WHERE id=? AND branch_id <=> ? FOR UPDATE', [input.id,currentBranch]);
      if (!current) throw new NotFoundException('Vehicle not found');
      const [[target]] = await db.execute<RowDataPacket[]>('SELECT id FROM branches WHERE id=?', [branch]);
      if (!target) throw new NotFoundException('Branch not found');
      await db.execute(`UPDATE fleet_vehicles SET branch_id=?, registration_plate=?, plate_key=?, make=?, model=?,
        vehicle_class=?, fuel_type=?, starting_odometer=? WHERE id=?`,
      [branch,input.plate,input.plate.replace(/[ -]/g,''),input.make,input.model,input.vehicleClass,input.fuelType,input.startingOdometer,input.id]);
      await db.execute(`UPDATE fleet_gps_assignments SET baseline_km=IF(baseline_km IS NULL,?,baseline_km+?)
        WHERE vehicle_id=? AND (baseline_km IS NULL OR active_vehicle IS NOT NULL)`,
      [input.startingOdometer,input.startingOdometer - (current.startingOdometer ?? input.startingOdometer),input.id]);
      await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at,details) VALUES (?,'fleet.vehicle_details_updated',?,UTC_TIMESTAMP(),?)",
        [actor,input.id,JSON.stringify({ plate:input.plate, before:current, after:{ ...input, branch } })]);
      await db.commit();
      return { id:input.id };
    } catch (error) {
      await db.rollback();
      this.rethrowDuplicate(error,'A vehicle with this plate is already registered.');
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
      await db.execute(
        `UPDATE fleet_maintenance SET status = ?, completed_on = ?, odometer = ?, cost = ?, receipt_reference = ?
         WHERE id = ? AND vehicle_id = ?`,
        [update.status, completion?.completedOn ?? null, completion?.odometer ?? null, completion?.cost ?? null,
          completion?.receiptReference ?? null, entryId, vehicleId],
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
      try {
        await db.execute(
          `INSERT INTO fleet_fuel (id, vehicle_id, filled_on, odometer, litres, total_cost, notes, receipt_reference, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
          [input.id, vehicleId, input.filledOn, input.odometer, input.litres, input.totalCost,
            input.notes ?? null, input.receiptReference ?? null, actor],
        );
      } catch (error) {
        this.rethrowDuplicate(error, 'This fuel entry was already saved.');
      }
      return { id: input.id };
    });
  }

  private async vehicle(db: Pick<PoolConnection, 'execute'>, branchId: string, vehicleId: string, lock: boolean) {
    const [rows] = await db.execute<VehicleRow[]>(
      `SELECT ${vehicleColumns} FROM fleet_vehicles v WHERE v.branch_id = ? AND v.id = ? ${lock ? 'FOR UPDATE' : ''}`,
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
