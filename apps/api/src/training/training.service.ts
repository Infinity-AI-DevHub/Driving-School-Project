import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { LearningService } from '../learning/learning';
import type { StaffIdentity } from '../staff/repository';
import { assignmentSchema, bookingSchema, creditSchema, scanSchema, slotSchema } from './contracts';

type Database = Connections['mysql'] | PoolConnection;
type Allowance = { code: string; label: string; lessons: number };
type Registration = RowDataPacket & { branch: string; package: Allowance[] | null };
const bookingFields = `b.id, b.class_code AS classCode, s.branch_id AS branch, s.instructor_id AS instructorId,
  r.full_name AS student, a.display_name AS instructor, v.registration_plate AS vehicle,
  DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS startsAt,
  b.started_at IS NOT NULL AS started, b.completed_at IS NOT NULL AS completed,
  (b.started_at IS NOT NULL OR UTC_TIMESTAMP() BETWEEN s.starts_at-INTERVAL 15 MINUTE AND s.starts_at+INTERVAL 1 HOUR) AS canScan,
  b.topics, b.score, b.comments`;
const bookingTables = `FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
  JOIN learner_registrations r ON r.id=b.registration_id JOIN staff_accounts a ON a.id=s.instructor_id
  JOIN fleet_vehicles v ON v.id=b.vehicle_id`;

@Injectable()
export class TrainingService {
  constructor(private readonly connections: Connections, private readonly learning: LearningService) {}

  private async transaction<T>(work: (db: PoolConnection) => Promise<T>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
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

  private checkBranch(actor: StaffIdentity, branch: string, office = false) {
    if ((actor.role !== 'owner' && !actor.branchIds.includes(branch)) || (office && actor.role === 'instructor')) {
      throw new ForbiddenException('You do not have access to this branch operation.');
    }
  }

  private async registration(db: Database, id: string, lock = false) {
    const [rows] = await db.execute<Registration[]>(
      `SELECT branch_id AS branch, JSON_EXTRACT(application, '$.pricing.lessons') AS package
       FROM learner_registrations WHERE id=? ${lock ? 'FOR UPDATE' : ''}`, [id],
    );
    if (!rows[0]) throw new NotFoundException('Registration not found.');
    return rows[0];
  }

  private async requirePass(db: Database, id: string) {
    if ((await this.learning.access(id, db)).mode !== 'passed') {
      throw new ForbiddenException('The school must confirm your DMT written pass first.');
    }
  }

  private async plan(db: Database, id: string, registration: Registration) {
    type Row = RowDataPacket & { classCode: string; instructorId: string | null; vehicleId: string | null;
      instructor: string | null; vehicle: string | null; extra: number; used: number };
    const [rows] = await db.execute<Row[]>(`
      SELECT p.code AS classCode, ta.instructor_id AS instructorId, ta.vehicle_id AS vehicleId,
        a.display_name AS instructor, v.registration_plate AS vehicle,
        COALESCE((SELECT SUM(e.lessons) FROM training_extra_credits e WHERE e.registration_id=? AND e.class_code=CAST(p.code AS BINARY)),0) AS extra,
        (SELECT COUNT(*) FROM training_bookings b WHERE b.registration_id=? AND b.class_code=CAST(p.code AS BINARY)) AS used
      FROM JSON_TABLE(?, '$[*]' COLUMNS(code VARCHAR(32) PATH '$.code')) p
      LEFT JOIN training_assignments ta ON ta.registration_id=? AND ta.class_code=CAST(p.code AS BINARY)
      LEFT JOIN staff_accounts a ON a.id=ta.instructor_id
      LEFT JOIN fleet_vehicles v ON v.id=ta.vehicle_id`, [id, id, JSON.stringify(registration.package ?? []), id]);
    return (registration.package ?? []).map((item) => {
      const row = rows.find(({ classCode }) => classCode === item.code);
      const paid = Number(row?.extra ?? 0);
      return { ...item, instructor: row?.instructor ?? null, vehicle: row?.vehicle ?? null,
        instructorId: row?.instructorId ?? null, vehicleId: row?.vehicleId ?? null,
        paid, remaining: Math.max(0, item.lessons + paid - Number(row?.used ?? 0)) };
    });
  }

  async student(id: string) {
    const db = this.connections.mysql;
    await this.requirePass(db, id);
    const registration = await this.registration(db, id);
    const plan = await this.plan(db, id, registration);
    const [bookings] = await db.execute<RowDataPacket[]>(`SELECT ${bookingFields} ${bookingTables}
      WHERE b.registration_id=? ORDER BY s.starts_at DESC`, [id]);
    const [available] = await db.execute<RowDataPacket[]>(`
      SELECT s.id, ta.class_code AS classCode, DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS startsAt
      FROM training_assignments ta JOIN training_slots s ON s.instructor_id=ta.instructor_id AND s.branch_id=?
      WHERE ta.registration_id=? AND s.starts_at>UTC_TIMESTAMP()
      AND NOT EXISTS (SELECT 1 FROM training_bookings b JOIN training_slots bs ON bs.id=b.slot_id
        WHERE b.slot_id=s.id OR (bs.starts_at=s.starts_at AND (b.vehicle_id=ta.vehicle_id OR b.registration_id=ta.registration_id)))
      ORDER BY s.starts_at LIMIT 250`, [registration.branch, id]);
    return { plan, bookings, slots: available.filter(({ classCode }) => plan.some(({ code, remaining }) => code === classCode && remaining > 0)) };
  }

  book(id: string, input: z.infer<typeof bookingSchema>) {
    return this.transaction(async (db) => {
      const registration = await this.registration(db, id, true);
      await this.requirePass(db, id);
      // Serialize vehicle allocations across registrations and instructor slots in this branch.
      await db.execute('SELECT id FROM branches WHERE id=? FOR UPDATE', [registration.branch]);
      const [existing] = await db.execute<RowDataPacket[]>(
        'SELECT id FROM training_bookings WHERE registration_id=? AND slot_id=? AND class_code=?', [id, input.slot, input.classCode]);
      if (existing[0]) return { id: existing[0].id as string };
      const assignment = (await this.plan(db, id, registration)).find(({ code }) => code === input.classCode);
      if (!assignment?.instructorId || !assignment.vehicleId) throw new ConflictException('Ask your branch to assign an instructor and vehicle first.');
      if (!assignment.remaining) throw new ConflictException('Contact your branch to arrange and pay for extra lessons.');
      const [slots] = await db.execute<RowDataPacket[]>(`
        SELECT s.id FROM training_slots s JOIN staff_branches sb ON sb.staff_id=s.instructor_id AND sb.branch_id=s.branch_id
        WHERE s.id=? AND s.branch_id=? AND s.instructor_id=? AND s.starts_at>UTC_TIMESTAMP()
        AND NOT EXISTS (SELECT 1 FROM training_bookings b JOIN training_slots bs ON bs.id=b.slot_id
         WHERE b.slot_id=s.id OR (bs.starts_at=s.starts_at AND (b.vehicle_id=? OR b.registration_id=?)))`,
      [input.slot, registration.branch, assignment.instructorId, assignment.vehicleId, id]);
      if (!slots.length) throw new ConflictException('This time is no longer available.');
      const booking = randomUUID();
      await db.execute(`INSERT INTO training_bookings (id,registration_id,class_code,slot_id,vehicle_id,booked_at)
        VALUES (?,?,?,?,?,UTC_TIMESTAMP())`, [booking, id, input.classCode, input.slot, assignment.vehicleId]);
      return { id: booking };
    });
  }

  async office(actor: StaffIdentity, branch: string, id: string) {
    this.checkBranch(actor, branch, true);
    const db = this.connections.mysql;
    const registration = await this.registration(db, id);
    if (registration.branch !== branch) throw new NotFoundException('Registration not found in this branch.');
    return this.plan(db, id, registration);
  }

  async staffView(actor: StaffIdentity, branch: string) {
    this.checkBranch(actor, branch);
    const db = this.connections.mysql;
    const office = actor.role !== 'instructor';
    const scope = office ? [branch] : [branch, actor.id];
    const instructorFilter = office ? '' : ' AND s.instructor_id=?';
    const [[slots], [bookings], [instructors], [vehicles]] = await Promise.all([
      db.execute<RowDataPacket[]>(`SELECT s.id, a.display_name AS instructor, DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS startsAt,
        b.id IS NOT NULL AS booked FROM training_slots s JOIN staff_accounts a ON a.id=s.instructor_id
        LEFT JOIN training_bookings b ON b.slot_id=s.id WHERE s.branch_id=? ${instructorFilter}
        AND s.starts_at>UTC_TIMESTAMP() ORDER BY s.starts_at LIMIT 250`, scope),
      db.execute<RowDataPacket[]>(`SELECT ${bookingFields} ${bookingTables} WHERE s.branch_id=? ${instructorFilter}
        AND (b.completed_at IS NULL OR b.completed_at>=UTC_TIMESTAMP()-INTERVAL 30 DAY)
        ORDER BY s.starts_at DESC LIMIT 250`, scope),
      office ? db.execute<RowDataPacket[]>(`SELECT a.id,a.display_name AS name FROM staff_branches sb
        JOIN staff_accounts a ON a.id=sb.staff_id WHERE sb.branch_id=? AND a.role='instructor' ORDER BY a.display_name`, [branch]) : [[]],
      office ? db.execute<RowDataPacket[]>(`SELECT id,registration_plate AS plate,vehicle_class AS classCode
        FROM fleet_vehicles WHERE branch_id=? ORDER BY registration_plate`, [branch]) : [[]],
    ]);
    return { slots, bookings, instructors, vehicles };
  }

  assign(actor: StaffIdentity, input: z.infer<typeof assignmentSchema>) {
    return this.transaction(async (db) => {
      const registration = await this.registration(db, input.registrationId, true);
      this.checkBranch(actor, registration.branch, true);
      this.checkClass(registration, input.classCode);
      const [resources] = await db.execute<RowDataPacket[]>(`SELECT a.id FROM staff_accounts a JOIN staff_branches sb ON sb.staff_id=a.id
        JOIN fleet_vehicles v ON v.branch_id=sb.branch_id WHERE sb.branch_id=? AND a.id=? AND a.role='instructor'
        AND v.id=? AND v.vehicle_class=? FOR SHARE`, [registration.branch, input.instructor, input.vehicle, input.classCode]);
      if (!resources.length) throw new BadRequestException('Select a branch instructor and a vehicle of this class.');
      await db.execute(`INSERT INTO training_assignments (registration_id,class_code,instructor_id,vehicle_id,assigned_by,assigned_at)
        VALUES (?,?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE instructor_id=?, vehicle_id=?, assigned_by=?, assigned_at=UTC_TIMESTAMP()`,
      [input.registrationId, input.classCode, input.instructor, input.vehicle, actor.id, input.instructor, input.vehicle, actor.id]);
      await db.execute('INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?, ?, ?, UTC_TIMESTAMP())',
        [actor.id, 'training.assignment', input.registrationId]);
    });
  }

  credit(actor: StaffIdentity, input: z.infer<typeof creditSchema>) {
    return this.transaction(async (db) => {
      const registration = await this.registration(db, input.registrationId, true);
      this.checkBranch(actor, registration.branch, true);
      this.checkClass(registration, input.classCode);
      const [previous] = await db.execute<RowDataPacket[]>(`SELECT lessons,amount_lkr AS amount FROM training_extra_credits
        WHERE registration_id=? AND class_code=? AND receipt_reference=?`, [input.registrationId, input.classCode, input.receipt]);
      if (previous[0]) {
        if (previous[0].lessons === input.lessons && Number(previous[0].amount) === input.amount) return;
        throw new ConflictException('This receipt already has a different lesson credit for this class.');
      }
      await db.execute(`INSERT INTO training_extra_credits
        (id,registration_id,class_code,lessons,amount_lkr,receipt_reference,recorded_by,recorded_at)
        VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP())`,
      [randomUUID(), input.registrationId, input.classCode, input.lessons, input.amount, input.receipt, actor.id]);
    });
  }

  private checkClass(registration: Registration, code: string) {
    if (!registration.package?.some((item) => item.code === code)) throw new BadRequestException('This class is not on the purchased package.');
  }

  slot(actor: StaffIdentity, input: z.infer<typeof slotSchema>) {
    this.checkBranch(actor, input.branch);
    const instructor = actor.role === 'instructor' ? actor.id : input.instructor;
    if (!instructor) throw new BadRequestException('Select an instructor.');
    const local = new Date(`${input.date}T${String(input.hour).padStart(2, '0')}:00:00+05:30`);
    if (local.getTime() <= Date.now() || local.getTime() > Date.now() + 90 * 86400000) {
      throw new BadRequestException('Choose a future time within 90 days.');
    }
    return this.transaction(async (db) => {
      const [rows] = await db.execute<RowDataPacket[]>(`SELECT a.id FROM staff_accounts a JOIN staff_branches sb ON sb.staff_id=a.id
        WHERE a.id=? AND a.role='instructor' AND sb.branch_id=? FOR UPDATE`, [instructor, input.branch]);
      if (!rows.length) throw new BadRequestException('Select a branch instructor.');
      const time = local.toISOString().slice(0, 19).replace('T', ' ');
      const [existing] = await db.execute<RowDataPacket[]>('SELECT branch_id AS branch FROM training_slots WHERE instructor_id=? AND starts_at=?', [instructor, time]);
      if (existing[0]?.branch === input.branch) return;
      if (existing.length) throw new ConflictException('The instructor has this hour open at another branch.');
      await db.execute('INSERT INTO training_slots (id,branch_id,instructor_id,starts_at) VALUES (?,?,?,?)', [randomUUID(), input.branch, instructor, time]);
    });
  }

  withdraw(actor: StaffIdentity, slot: string) {
    return this.transaction(async (db) => {
      const [rows] = await db.execute<RowDataPacket[]>(
        'SELECT branch_id AS branch, instructor_id AS instructor FROM training_slots WHERE id=?', [slot]);
      const row = rows[0];
      if (!row) return;
      this.checkBranch(actor, row.branch);
      if (actor.role === 'instructor' && actor.id !== row.instructor) {
        throw new ForbiddenException('Only the assigned instructor or branch office can withdraw this slot.');
      }
      await db.execute('SELECT id FROM branches WHERE id=? FOR UPDATE', [row.branch]);
      const [bookings] = await db.execute<RowDataPacket[]>('SELECT id FROM training_bookings WHERE slot_id=?', [slot]);
      if (bookings.length) throw new ConflictException('This slot already has a booking.');
      await db.execute('DELETE FROM training_slots WHERE id=? AND starts_at>UTC_TIMESTAMP()', [slot]);
    });
  }

  scan(actor: StaffIdentity, booking: string, input: z.infer<typeof scanSchema>) {
    return this.transaction(async (db) => {
      const [rows] = await db.execute<RowDataPacket[]>(`SELECT b.started_at AS started, b.completed_at AS completed, s.branch_id AS branch,
        s.instructor_id AS instructor, UTC_TIMESTAMP() BETWEEN s.starts_at-INTERVAL 15 MINUTE AND s.starts_at+INTERVAL 1 HOUR AS canStart,
        EXISTS(SELECT 1 FROM student_accounts sa WHERE sa.registration_id=b.registration_id AND sa.digital_id=?) AS valid
        FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id WHERE b.id=? FOR UPDATE`, [input.qr.slice('ruwansiri:student:'.length), booking]);
      const row = rows[0];
      if (!row) throw new NotFoundException('Booking not found.');
      this.checkBranch(actor, row.branch);
      if (actor.role !== 'owner' && (actor.role !== 'instructor' || actor.id !== row.instructor)) {
        throw new ForbiddenException('Only the booked instructor or owner can record attendance.');
      }
      if (row.completed || (input.action === 'start' ? row.started || !row.canStart : !row.started) || !row.valid) {
        throw new ConflictException('Check the lesson status and scan the digital ID of the booked student.');
      }
      if (input.action === 'start') {
        await db.execute('UPDATE training_bookings SET started_at=UTC_TIMESTAMP() WHERE id=?', [booking]);
      } else {
        await db.execute(`UPDATE training_bookings SET completed_at=UTC_TIMESTAMP(),topics=?,score=?,comments=?
          WHERE id=?`, [JSON.stringify(input.topics), input.score, input.comments || null, booking]);
      }
      await db.execute('INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,?,?,UTC_TIMESTAMP())',
        [actor.id, `training.${input.action}`, booking]);
    });
  }
}
