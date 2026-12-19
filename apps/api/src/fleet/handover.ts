import { randomUUID } from 'node:crypto';
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, HttpCode, Injectable, NotFoundException, Param, Post, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import sharp from 'sharp';
import { employeeQr } from '../auth/digital-id';
import { Connections } from '../infrastructure/connections';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import type { StaffIdentity } from '../staff/repository';

const checkout = z.object({
  vehicle: z.uuid(), purpose: z.enum(['Teaching', 'Maintenance', 'Repair', 'Refuelling', 'Other']),
  booking: z.uuid().optional(), notes: z.string().trim().max(500),
}).strict().refine((value) => value.purpose === 'Teaching' ? Boolean(value.booking) : !value.booking && Boolean(value.notes));
const release = z.object({ qr: employeeQr }).strict();
const expenseSchema = z.object({
  id: z.uuid(), kind: z.enum(['Fuel', 'Maintenance', 'Repair', 'Parking', 'Toll', 'Other', 'Tyre inflation', 'Tyre puncture repair', 'Towing', 'Vehicle cleaning']),
  description: z.string().trim().min(1).max(250),
  amount: z.string().regex(/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/).refine((value) => Number(value) > 0),
  receipt: z.string().min(4).max(80_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).strict();

const availableAtBranch = `(v.archived_at IS NULL AND (v.branch_id=? OR (v.branch_id IS NULL AND v.make IS NOT NULL AND v.model IS NOT NULL
  AND v.vehicle_class IS NOT NULL AND v.fuel_type IS NOT NULL AND v.starting_odometer IS NOT NULL)))`;

const instructorEligibility = `(
  EXISTS(SELECT 1 FROM training_assignments ta JOIN learner_registrations r ON r.id=ta.registration_id
    WHERE ta.instructor_id=? AND r.branch_id=? AND ta.class_code=v.vehicle_class)
  OR EXISTS(SELECT 1 FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
    WHERE b.vehicle_id=v.id AND s.instructor_id=? AND s.branch_id=? AND b.completed_at IS NULL AND s.cancelled_at IS NULL
      AND s.starts_at BETWEEN UTC_TIMESTAMP()-INTERVAL 1 HOUR AND UTC_TIMESTAMP()+INTERVAL 1 DAY)
)`;

@Injectable()
export class VehicleHandover {
  constructor(private readonly connections: Connections) {}

  branch(actor: StaffIdentity, branch: string) {
    if (actor.role !== 'owner' && !actor.branchIds.includes(branch)) throw new ForbiddenException('This branch is outside your workspace.');
  }

  private async transaction<T>(work: (db: PoolConnection) => Promise<T>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const result = await work(db);
      await db.commit();
      return result;
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  async list(actor: StaffIdentity, branch: string) {
    this.branch(actor, branch);
    const driver = actor.role === 'instructor';
    const db = this.connections.mysql;
    const [requests] = await db.execute<RowDataPacket[]>(`
      SELECT h.id, h.driver_id AS driverId, a.display_name AS driver, v.registration_plate AS plate, h.purpose, h.notes,
        h.receipt_reference AS receipt, r.full_name AS learner,
        h.released_at IS NOT NULL AS released, h.returned_at IS NOT NULL AS returned,
        DATE_FORMAT(h.requested_at,'%Y-%m-%dT%H:%i:%sZ') AS requestedAt,
        DATE_FORMAT(h.released_at,'%Y-%m-%dT%H:%i:%sZ') AS releasedAt,
        DATE_FORMAT(h.returned_at,'%Y-%m-%dT%H:%i:%sZ') AS returnedAt,
        release_staff.display_name AS releasedBy, return_staff.display_name AS returnedBy
      FROM vehicle_handovers h JOIN staff_accounts a ON a.id=h.driver_id JOIN fleet_vehicles v ON v.id=h.vehicle_id
      LEFT JOIN training_bookings b ON b.id=h.booking_id LEFT JOIN learner_registrations r ON r.id=b.registration_id
      LEFT JOIN staff_accounts release_staff ON release_staff.id=h.released_by LEFT JOIN staff_accounts return_staff ON return_staff.id=h.returned_by
      WHERE h.branch_id=? ${driver ? 'AND h.driver_id=?' : ''}
        AND (h.released_at IS NOT NULL OR h.requested_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR)
      ORDER BY h.returned_at IS NOT NULL, h.requested_at DESC LIMIT 100`, driver ? [branch, actor.id] : [branch]);
    const [bookings] = driver || actor.role === 'owner' ? await db.execute<RowDataPacket[]>(`
      SELECT b.id, b.vehicle_id AS vehicleId, r.full_name AS learner, DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS startsAt
      FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id JOIN learner_registrations r ON r.id=b.registration_id
      WHERE s.branch_id=? AND (s.instructor_id=? OR ?=1) AND b.completed_at IS NULL AND s.cancelled_at IS NULL
        AND s.starts_at BETWEEN UTC_TIMESTAMP()-INTERVAL 1 HOUR AND UTC_TIMESTAMP()+INTERVAL 1 DAY ORDER BY s.starts_at`,
    [branch, actor.id, actor.role === 'owner' ? 1 : 0]) : [[]];
    const [vehicles] = await db.execute<RowDataPacket[]>(`
      SELECT v.id,v.registration_plate AS plate,v.vehicle_class AS category,v.branch_id IS NULL AS shared,
        EXISTS(SELECT 1 FROM vehicle_handovers h WHERE h.vehicle_id=v.id AND h.returned_at IS NULL
          AND (h.released_at IS NOT NULL OR h.requested_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR)) AS busy
      FROM fleet_vehicles v WHERE ${availableAtBranch} ${driver ? `AND ${instructorEligibility}` : ''}
      ORDER BY v.registration_plate`, driver ? [branch, actor.id, branch, actor.id, branch] : [branch]);
    return { requests, bookings, vehicles };
  }

  create(actor: StaffIdentity, branch: string, input: z.infer<typeof checkout>) {
    this.branch(actor, branch);
    if (actor.role !== 'instructor' && actor.role !== 'owner') throw new ForbiddenException('Only an instructor or owner can request the vehicle.');
    return this.transaction(async (db) => {
      const vehicle = input.vehicle;
      const [rows] = await db.execute<RowDataPacket[]>(`
        SELECT v.id FROM fleet_vehicles v WHERE v.id=? AND ${availableAtBranch}
        ${actor.role === 'instructor' ? `AND ${instructorEligibility}` : ''} FOR UPDATE`,
      actor.role === 'instructor' ? [vehicle, branch, actor.id, branch, actor.id, branch] : [vehicle, branch]);
      if (!rows.length) throw new ConflictException('Select a vehicle eligible for your branch and training assignments.');
      if (input.booking) {
        const [lesson] = await db.execute<RowDataPacket[]>(`
          SELECT b.id FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
          WHERE b.id=? AND b.vehicle_id=? AND s.branch_id=? AND (s.instructor_id=? OR ?=1) AND b.completed_at IS NULL AND s.cancelled_at IS NULL
            AND s.starts_at BETWEEN UTC_TIMESTAMP()-INTERVAL 1 HOUR AND UTC_TIMESTAMP()+INTERVAL 1 DAY`,
        [input.booking, vehicle, branch, actor.id, actor.role === 'owner' ? 1 : 0]);
        if (!lesson.length) throw new ConflictException('Select an upcoming lesson for this vehicle.');
      }
      const [active] = await db.execute<RowDataPacket[]>(`
        SELECT id,branch_id AS branch,driver_id AS driver,purpose,booking_id AS booking,notes,released_at AS released
        FROM vehicle_handovers WHERE vehicle_id=? AND returned_at IS NULL
          AND (released_at IS NOT NULL OR requested_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR) FOR UPDATE`, [vehicle]);
      const previous = active[0];
      if (previous) {
        if (!previous.released && previous.branch === branch && previous.driver === actor.id && previous.purpose === input.purpose &&
          previous.booking === (input.booking ?? null) && previous.notes === (input.notes || null)) return { id: previous.id };
        throw new ConflictException('This vehicle has an active handover.');
      }
      const id = randomUUID();
      await db.execute(`INSERT INTO vehicle_handovers (id,branch_id,vehicle_id,driver_id,purpose,booking_id,notes,requested_at)
        VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP())`, [id, branch, vehicle, actor.id, input.purpose, input.booking ?? null, input.notes || null]);
      return { id };
    });
  }

  release(actor: StaffIdentity, branch: string, id: string, token: string) {
    this.branch(actor, branch);
    if (actor.role === 'instructor') throw new ForbiddenException('Office staff must confirm the handover.');
    return this.transaction(async (db) => {
      const [rows] = await db.execute<RowDataPacket[]>(`
        SELECT h.driver_id AS driver,h.vehicle_id AS vehicle,h.purpose,
          EXISTS(SELECT 1 FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
            WHERE b.id=h.booking_id AND b.completed_at IS NULL AND s.cancelled_at IS NULL
              AND s.starts_at BETWEEN UTC_TIMESTAMP()-INTERVAL 1 HOUR AND UTC_TIMESTAMP()+INTERVAL 1 DAY) AS lessonActive,
          EXISTS(SELECT 1 FROM staff_accounts a WHERE a.id=h.driver_id AND a.digital_id=?) AS valid
        FROM vehicle_handovers h JOIN fleet_vehicles v ON v.id=h.vehicle_id AND v.archived_at IS NULL WHERE h.id=? AND h.branch_id=? AND h.released_at IS NULL
          AND h.requested_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR FOR UPDATE`, [token.slice('ruwansiri:employee:'.length), id, branch]);
      const row = rows[0];
      if (!row?.valid) throw new ConflictException('Scan the digital employee ID of the driver for this request.');
      if (row.driver === actor.id) throw new ForbiddenException('Another authorized staff member must confirm the handover.');
      const [maintenance] = await db.execute<RowDataPacket[]>(
        "SELECT id FROM fleet_maintenance WHERE vehicle_id=? AND status='In service' LIMIT 1", [row.vehicle]);
      if (row.purpose === 'Teaching') {
        if (!row.lessonActive) throw new ConflictException('The linked training session is no longer eligible for this handover.');
        if (maintenance.length) throw new ConflictException('This vehicle is in service.');
      }
      await db.execute(`UPDATE vehicle_handovers SET released_at=UTC_TIMESTAMP(),released_by=? WHERE id=?`, [actor.id, id]);
    });
  }

  returned(actor: StaffIdentity, branch: string, id: string, token: string) {
    this.branch(actor, branch);
    if (actor.role === 'instructor') throw new ForbiddenException('Office staff must confirm the return.');
    return this.transaction(async (db) => {
      const [rows] = await db.execute<RowDataPacket[]>(`
        SELECT h.driver_id AS driver, EXISTS(SELECT 1 FROM staff_accounts a WHERE a.id=h.driver_id AND a.digital_id=?) AS valid
        FROM vehicle_handovers h WHERE h.id=? AND h.branch_id=? AND h.released_at IS NOT NULL AND h.returned_at IS NULL FOR UPDATE`,
      [token.slice('ruwansiri:employee:'.length), id, branch]);
      if (!rows[0]?.valid) throw new ConflictException('Scan the driver’s digital employee ID for this vehicle return.');
      if (rows[0].driver === actor.id) throw new ForbiddenException('Another authorized staff member must confirm the return.');
      await db.execute('UPDATE vehicle_handovers SET returned_at=UTC_TIMESTAMP(),returned_by=? WHERE id=?', [actor.id, id]);
    });
  }

  private async expenseAccess(actor: StaffIdentity, branch: string, id: string) {
    this.branch(actor, branch);
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(`
      SELECT driver_id AS driver FROM vehicle_handovers WHERE id=? AND branch_id=? AND released_at IS NOT NULL`, [id, branch]);
    if (!rows[0] || (actor.role === 'instructor' && rows[0].driver !== actor.id)) {
      throw new ForbiddenException('Expenses are available for your authorized vehicle handovers.');
    }
  }

  async expenses(actor: StaffIdentity, branch: string, id: string) {
    await this.expenseAccess(actor, branch, id);
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(`
      SELECT e.id,e.kind,e.description,e.amount_lkr AS amount,DATE_FORMAT(e.created_at,'%Y-%m-%dT%H:%i:%sZ') AS createdAt,
        COALESCE(l.fuel_id,l.maintenance_id) AS fleetRecord
      FROM vehicle_handover_expenses e LEFT JOIN vehicle_handover_fleet_links l ON l.expense_id=e.id
      WHERE e.handover_id=? ORDER BY e.created_at DESC,e.id DESC`, [id]);
    return rows;
  }

  async fleetLinks(actor: StaffIdentity, branch: string, id: string, expense: string) {
    await this.expenseAccess(actor, branch, id);
    if (actor.role !== 'front_desk' && actor.role !== 'owner') throw new ForbiddenException('Front desk access is required.');
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(`
      SELECT 'fuel' AS kind,f.id,DATE_FORMAT(f.filled_on,'%Y-%m-%d') AS recordedOn,CONCAT(f.litres,' L') AS detail
      FROM vehicle_handover_expenses e JOIN vehicle_handovers h ON h.id=e.handover_id
      JOIN fleet_fuel f ON f.vehicle_id=h.vehicle_id AND f.total_cost=e.amount_lkr
      LEFT JOIN vehicle_handover_fleet_links l ON l.fuel_id=f.id
      WHERE e.id=? AND e.handover_id=? AND e.kind='Fuel' AND (l.expense_id IS NULL OR l.expense_id=e.id)
      UNION ALL
      SELECT 'maintenance',m.id,DATE_FORMAT(m.completed_on,'%Y-%m-%d'),m.description
      FROM vehicle_handover_expenses e JOIN vehicle_handovers h ON h.id=e.handover_id
      JOIN fleet_maintenance m ON m.vehicle_id=h.vehicle_id AND m.kind=CASE e.kind WHEN 'Tyre inflation' THEN 'Maintenance' WHEN 'Tyre puncture repair' THEN 'Repair' ELSE e.kind END AND m.cost=e.amount_lkr
      LEFT JOIN vehicle_handover_fleet_links l ON l.maintenance_id=m.id
      WHERE e.id=? AND e.handover_id=? AND m.status='Completed' AND (l.expense_id IS NULL OR l.expense_id=e.id)
      ORDER BY recordedOn DESC LIMIT 100`, [expense,id,expense,id]);
    return rows;
  }

  async linkFleet(actor: StaffIdentity, branch: string, id: string, expense: string, input: { kind: 'fuel' | 'maintenance'; record: string }) {
    const options = await this.fleetLinks(actor, branch, id, expense);
    if (!options.some(({ kind, id }) => kind === input.kind && id === input.record)) {
      throw new ConflictException('Choose a matching fleet record for this expense.');
    }
    try {
      await this.transaction(async (db) => {
        const [[row]] = await db.execute<RowDataPacket[]>(`
          SELECT h.vehicle_id AS vehicle,e.amount_lkr AS amount,e.kind FROM vehicle_handover_expenses e
          JOIN vehicle_handovers h ON h.id=e.handover_id WHERE h.id=? AND h.branch_id=? AND e.id=? FOR UPDATE`,
        [id,branch,expense]);
        if (!row) throw new NotFoundException('Vehicle expense not found.');
        const [[linked]] = await db.execute<RowDataPacket[]>(
          'SELECT fuel_id AS fuel,maintenance_id AS maintenance FROM vehicle_handover_fleet_links WHERE expense_id=?', [expense]);
        if (linked) {
          if (linked[input.kind] === input.record) return;
          throw new ConflictException('This expense already has a fleet link.');
        }
        const [[finance]] = await db.execute<RowDataPacket[]>(
          "SELECT source_id FROM finance_matches WHERE source='handover' AND source_id=? AND active FOR UPDATE", [expense]);
        if (finance) throw new ConflictException('Remove the finance confirmation before linking this expense.');
        const [records] = await db.execute<RowDataPacket[]>(input.kind === 'fuel' ?
          "SELECT id FROM fleet_fuel WHERE id=? AND vehicle_id=? AND total_cost=? AND ?='Fuel' FOR SHARE" :
          "SELECT id FROM fleet_maintenance WHERE id=? AND vehicle_id=? AND cost=? AND kind=? AND status='Completed' FOR SHARE",
        [input.record,row.vehicle,row.amount,row.kind === 'Tyre inflation' ? 'Maintenance' : row.kind === 'Tyre puncture repair' ? 'Repair' : row.kind]);
        if (!records.length) throw new ConflictException('The fleet record no longer matches.');
        await db.execute('INSERT INTO vehicle_handover_fleet_links (expense_id,fuel_id,maintenance_id,linked_by,linked_at) VALUES (?,?,?,?,UTC_TIMESTAMP())',
          [expense,input.kind === 'fuel' ? input.record : null,input.kind === 'maintenance' ? input.record : null,actor.id]);
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw new ConflictException('This fleet record is already linked.');
      throw error;
    }
  }

  async receipt(actor: StaffIdentity, branch: string, id: string, expense: string) {
    await this.expenseAccess(actor, branch, id);
    const [rows] = await this.connections.mysql.execute<(RowDataPacket & { receipt: Buffer })[]>(
      'SELECT receipt_jpeg AS receipt FROM vehicle_handover_expenses WHERE handover_id=? AND id=?', [id, expense]);
    if (!rows[0]) throw new ForbiddenException('Receipt is unavailable.');
    return { jpeg: rows[0].receipt.toString('base64') };
  }

  async recordExpense(actor: StaffIdentity, branch: string, id: string, input: z.infer<typeof expenseSchema>) {
    await this.expenseAccess(actor, branch, id);
    let jpeg: Buffer;
    try {
      const bytes = Buffer.from(input.receipt, 'base64');
      if (bytes.toString('base64') !== input.receipt) throw new Error('Invalid receipt encoding');
      const image = sharp(bytes, { limitInputPixels: 1_000_000, failOn: 'warning' });
      if ((await image.metadata()).format !== 'jpeg') throw new Error('Invalid receipt format');
      jpeg = await image.jpeg({ quality: 82 }).toBuffer();
      if (jpeg.length > 65_000) throw new Error('Receipt is too large');
    } catch {
      throw new BadRequestException('Attach a clear receipt image and try again.');
    }
    await this.transaction(async (db) => {
      await db.execute('SELECT id FROM vehicle_handovers WHERE id=? FOR UPDATE', [id]);
      const [rows] = await db.execute<RowDataPacket[]>(
        'SELECT handover_id AS handover,created_by AS author,kind,description,amount_lkr AS amount,receipt_jpeg AS receipt FROM vehicle_handover_expenses WHERE id=?', [input.id]);
      if (rows[0]) {
        const row = rows[0];
        if (row.handover === id && row.author === actor.id && row.kind === input.kind && row.description === input.description &&
          Number(row.amount) === Number(input.amount) && Buffer.isBuffer(row.receipt) && row.receipt.equals(jpeg)) return;
        throw new ConflictException('This expense submission was already used.');
      }
      await db.execute(`INSERT INTO vehicle_handover_expenses
        (id,handover_id,kind,description,amount_lkr,receipt_jpeg,created_by,created_at) VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP())`,
      [input.id,id,input.kind,input.description,input.amount,jpeg,actor.id]);
    });
  }
}

@Controller('staff/vehicle-handover/:branch')
export class VehicleHandoverController {
  constructor(private readonly auth: StaffAuth, private readonly handovers: VehicleHandover) {}

  private actor(request: IncomingMessage, write = false) {
    if (write) verifyOrigin(request);
    return this.auth.getIdentity(sessionToken(request));
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() request: IncomingMessage, @Param('branch') branch: string) {
    return this.handovers.list(await this.actor(request), parse(z.uuid(), branch));
  }

  @Post()
  async create(@Req() request: IncomingMessage, @Param('branch') branch: string, @Body() body: unknown) {
    return this.handovers.create(await this.actor(request, true), parse(z.uuid(), branch), parse(checkout, body));
  }

  @Post(':id/release')
  @HttpCode(204)
  async release(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Body() body: unknown) {
    await this.handovers.release(await this.actor(request, true), parse(z.uuid(), branch), parse(z.uuid(), id), parse(release, body).qr);
  }

  @Post(':id/return')
  @HttpCode(204)
  async returned(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Body() body: unknown) {
    await this.handovers.returned(await this.actor(request, true), parse(z.uuid(), branch), parse(z.uuid(), id), parse(release, body).qr);
  }

  @Get(':id/expenses')
  @Header('Cache-Control', 'no-store')
  async expenses(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string) {
    return this.handovers.expenses(await this.actor(request), parse(z.uuid(), branch), parse(z.uuid(), id));
  }

  @Post(':id/expenses')
  @HttpCode(204)
  async recordExpense(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Body() body: unknown) {
    await this.handovers.recordExpense(await this.actor(request, true), parse(z.uuid(), branch), parse(z.uuid(), id), parse(expenseSchema, body));
  }

  @Get(':id/expenses/:expense/fleet-link')
  @Header('Cache-Control', 'no-store')
  async fleetLinks(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Param('expense') expense: string) {
    return this.handovers.fleetLinks(await this.actor(request), parse(z.uuid(), branch), parse(z.uuid(), id), parse(z.uuid(), expense));
  }

  @Post(':id/expenses/:expense/fleet-link')
  @HttpCode(204)
  async linkFleet(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Param('expense') expense: string,
    @Body() body: unknown) {
    await this.handovers.linkFleet(await this.actor(request,true), parse(z.uuid(), branch), parse(z.uuid(), id), parse(z.uuid(), expense),
      parse(z.object({ kind: z.enum(['fuel','maintenance']), record: z.uuid() }).strict(), body));
  }

  @Get(':id/expenses/:expense/receipt')
  @Header('Cache-Control', 'no-store')
  async receipt(@Req() request: IncomingMessage, @Param('branch') branch: string, @Param('id') id: string, @Param('expense') expense: string) {
    return this.handovers.receipt(await this.actor(request), parse(z.uuid(), branch), parse(z.uuid(), id), parse(z.uuid(), expense));
  }

}
