import { vehicleAtBranch } from '../fleet/branch-availability';
import { bookingNotices, learnerNotice } from '../messaging/learner-notices';
import { extraLessonPayment, lessonRecorded, lessonCompleted } from '../messaging/sms-templates';
import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { LearningService } from '../learning/learning';
import type { StaffIdentity } from '../staff/repository';
import { assignmentSchema, bookingSchema, creditSchema, drivingActionSchema, manualSessionSchema, moveSlotSchema, scanSchema, slotSchema } from './contracts';

import { PracticalCurriculum } from './curriculum';

type Database = Connections['mysql'] | PoolConnection;
type Allowance = { code: string; label: string; lessons: number };
type Registration = RowDataPacket & { branch: string; package: Allowance[] | null };
const bookingFields = `b.id,CAST(b.registration_id AS CHAR) AS registrationId,b.vehicle_id AS vehicleId, b.slot_id AS slotId, s.cancelled_at IS NOT NULL AS cancelled,
  s.cancelled_at IS NULL AND b.started_at IS NULL AND s.starts_at>UTC_TIMESTAMP() AS canMove,
  (s.moved_at IS NOT NULL OR EXISTS(SELECT 1 FROM training_schedule_changes c WHERE c.booking_id=b.id)) AS moved, b.class_code AS classCode, s.branch_id AS branch, s.instructor_id AS instructorId,
  r.full_name AS student, a.display_name AS instructor, v.registration_plate AS vehicle,
  DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS startsAt,
  b.started_at IS NOT NULL AS started, b.completed_at IS NOT NULL AS completed,
  (b.started_at IS NOT NULL OR UTC_TIMESTAMP() BETWEEN s.starts_at-INTERVAL 15 MINUTE AND s.starts_at+INTERVAL 1 HOUR) AS canScan,
  b.planned_topic AS plannedTopic, b.topics, b.score, b.comments, DATE_FORMAT(b.started_at,'%Y-%m-%dT%H:%i:%sZ') AS actualStart,
  DATE_FORMAT(b.completed_at,'%Y-%m-%dT%H:%i:%sZ') AS actualEnd,
  EXISTS(SELECT 1 FROM training_manual_entries me WHERE me.booking_id=b.id) AS \`manual\``;
const bookingTables = `FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
  JOIN learner_registrations r ON r.id=b.registration_id JOIN staff_accounts a ON a.id=s.instructor_id
  JOIN fleet_vehicles v ON v.id=b.vehicle_id`;

@Injectable()
export class TrainingService {
  constructor(private readonly connections: Connections, private readonly learning: LearningService, private readonly curriculum: PracticalCurriculum) {}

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

  async planTopic(actor: StaffIdentity,id:string,topic:string|null) {
    return this.transaction(async db=>{
      const [[row]]=await db.execute<RowDataPacket[]>(`SELECT s.branch_id AS branch,s.instructor_id AS instructor,b.class_code AS classCode,
        b.completed_at AS completed,s.cancelled_at AS cancelled FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id WHERE b.id=? FOR UPDATE`,[id]);
      if(!row)throw new NotFoundException('Booking not found.');
      this.checkBranch(actor,row.branch);
      if(actor.role==='instructor' && row.instructor!==actor.id)throw new ForbiddenException('Only the booked instructor may plan this lesson.');
      if(row.completed || row.cancelled)throw new ConflictException('Choose an active booking.');
      if(topic && !(await this.curriculum.topicsForCompletion(db,row.classCode)).includes(topic))throw new BadRequestException('Choose a topic assigned to this vehicle class.');
      await db.execute('UPDATE training_bookings SET planned_topic=? WHERE id=?',[topic,id]);
      await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at) VALUES (?,'training.topic_planned',?,UTC_TIMESTAMP())",[actor.id,id]);
    });
  }

  private async registration(db: Database, id: string, lock = false) {
    const [rows] = await db.execute<Registration[]>(
      `SELECT branch_id AS branch, JSON_EXTRACT(application, '$.pricing.lessons') AS package
       FROM learner_registrations WHERE id=? ${lock ? 'FOR UPDATE' : ''}`, [id],
    );
    if (!rows[0]) throw new NotFoundException('Registration not found.');
    const row = rows[0];
    return { ...row, package: typeof row.package === 'string' ? JSON.parse(row.package) as Allowance[] : row.package };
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
      SELECT p.code AS classCode, ta.instructor_id AS instructorId, v.id AS vehicleId,
        a.display_name AS instructor, v.registration_plate AS vehicle,
        COALESCE((SELECT SUM(e.lessons) FROM training_extra_credits e WHERE e.registration_id=? AND e.class_code=CAST(p.code AS BINARY)),0) AS extra,
        (SELECT COUNT(*) FROM training_bookings b JOIN training_slots used_slot ON used_slot.id=b.slot_id
          WHERE b.registration_id=? AND b.class_code=CAST(p.code AS BINARY) AND used_slot.cancelled_at IS NULL) AS used
      FROM JSON_TABLE(?, '$[*]' COLUMNS(code VARCHAR(32) PATH '$.code')) p
      LEFT JOIN training_assignments ta ON ta.registration_id=? AND ta.class_code=CAST(p.code AS BINARY)
      LEFT JOIN staff_accounts a ON a.id=ta.instructor_id
      LEFT JOIN fleet_vehicles v ON v.id=ta.vehicle_id AND v.archived_at IS NULL AND ${vehicleAtBranch('v','?')}`, [id, id, JSON.stringify(registration.package ?? []), id, registration.branch]);
    return (registration.package ?? []).map((item) => {
      const row = rows.find(({ classCode }) => classCode === item.code);
      const paid = Number(row?.extra ?? 0);
      return { ...item, instructor: row?.instructor ?? null, vehicle: row?.vehicle ?? null,
        instructorId: row?.instructorId ?? null, vehicleId: row?.vehicleId ?? null,
        paid, remaining: Math.max(0, item.lessons + paid - Number(row?.used ?? 0)) };
    });
  }

  private async withDrivingPeriods(bookings: RowDataPacket[]) {
    if (!bookings.length) return bookings;
    const [periods] = await this.connections.mysql.query<RowDataPacket[]>(`SELECT id,booking_id AS bookingId,topic,comments,
      DATE_FORMAT(started_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS startedAt,
      DATE_FORMAT(ended_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS endedAt
      FROM training_driving_periods WHERE booking_id IN (?) ORDER BY started_at,id`, [bookings.map(({id})=>id)]);
    return bookings.map(booking=>({...booking,periods:periods.filter(period=>period.bookingId===booking.id)}));
  }

  async student(id: string) {
    const db = this.connections.mysql;
    await this.requirePass(db, id);
    const registration = await this.registration(db, id);
    const plan = await this.plan(db, id, registration);
    const [bookings] = await db.execute<RowDataPacket[]>(`SELECT ${bookingFields} ${bookingTables}
      WHERE b.registration_id=? ORDER BY s.starts_at DESC`, [id]);
    const [slots] = await db.execute<RowDataPacket[]>(`
      SELECT s.id, ta.class_code AS classCode, DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS startsAt,
        s.capacity-(SELECT COUNT(*) FROM training_bookings b WHERE b.slot_id=s.id) AS seats
      FROM training_assignments ta JOIN training_slots s ON s.instructor_id=ta.instructor_id AND s.branch_id=?
      JOIN staff_branches sb ON sb.staff_id=s.instructor_id AND sb.branch_id=s.branch_id
      JOIN fleet_vehicles v ON v.id=ta.vehicle_id AND v.archived_at IS NULL AND ${vehicleAtBranch('v','s.branch_id')}
      WHERE ta.registration_id=? AND s.starts_at>UTC_TIMESTAMP() AND s.cancelled_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM training_bookings b JOIN training_slots bs ON bs.id=b.slot_id
        WHERE bs.cancelled_at IS NULL AND bs.starts_at=s.starts_at
          AND (b.registration_id=ta.registration_id OR (b.vehicle_id=ta.vehicle_id AND bs.id<>s.id)))
      HAVING seats>0 ORDER BY s.starts_at LIMIT 250`, [registration.branch, id]);
    const [instructors] = await db.execute<(RowDataPacket & {id:string;name:string;classCode:string;label:string})[]>(`
      SELECT a.id,a.display_name AS name,c.code AS classCode,c.label
      FROM staff_branches sb JOIN staff_accounts a ON a.id=sb.staff_id AND a.role='instructor'
      JOIN instructor_vehicle_classes ic ON ic.staff_id=a.id
      JOIN pricing_vehicle_classes c ON c.code=ic.class_code
      WHERE sb.branch_id=? AND EXISTS (
        SELECT 1 FROM JSON_TABLE(?, '$[*]' COLUMNS(code VARCHAR(32) PATH '$.code')) p WHERE BINARY p.code=BINARY c.code
      ) ORDER BY c.code,a.display_name,a.id`,[registration.branch,JSON.stringify(registration.package ?? [])]);
    const curriculum = await this.curriculum.list();
    const topicsByClass = Object.fromEntries(curriculum.filter(({ code }) => plan.some((item) => item.code === code)).map(({ code, topics }) => [code, topics]));
    return { plan, bookings: await this.withDrivingPeriods(bookings), slots, instructors, topicsByClass, topicGroupsByClass:Object.fromEntries(curriculum.filter(({code})=>plan.some(item=>item.code===code)).map(({code,groups})=>[code,groups])) };
  }

  private async availableSlot(db: PoolConnection, input: { slot: string; branch: string; instructor: string; vehicle: string; learner: string }) {
    const [[vehicle]] = await db.execute<RowDataPacket[]>(
      `SELECT v.id FROM fleet_vehicles v WHERE v.id=? AND v.archived_at IS NULL AND ${vehicleAtBranch('v','?')} FOR UPDATE`, [input.vehicle,input.branch]);
    if (!vehicle) throw new ConflictException('The assigned vehicle is no longer available at this branch.');
    const [rows] = await db.execute<(RowDataPacket & { startsAt: string })[]>(`
      SELECT DATE_FORMAT(s.starts_at,'%Y-%m-%d %H:%i:%s') AS startsAt
      FROM training_slots s JOIN staff_branches sb ON sb.staff_id=s.instructor_id AND sb.branch_id=s.branch_id
      WHERE s.id=? AND s.branch_id=? AND s.instructor_id=? AND s.starts_at>UTC_TIMESTAMP() AND s.cancelled_at IS NULL
      AND (SELECT COUNT(*) FROM training_bookings b WHERE b.slot_id=s.id)<s.capacity
      AND NOT EXISTS (SELECT 1 FROM training_bookings b JOIN training_slots bs ON bs.id=b.slot_id
        WHERE bs.cancelled_at IS NULL AND bs.starts_at=s.starts_at
          AND (b.registration_id=? OR (b.vehicle_id=? AND bs.id<>s.id)))`,
    [input.slot, input.branch, input.instructor, input.learner, input.vehicle]);
    if (!rows[0]) throw new ConflictException('This time is full or no longer available.');
    return rows[0];
  }

  book(id: string, input: z.infer<typeof bookingSchema>) {
    return this.transaction(async (db) => {
      const registration = await this.registration(db, id, true);
      await this.requirePass(db, id);
      // Serialize vehicle allocations across registrations and instructor slots in this branch.
      await db.execute('SELECT id FROM branches WHERE id=? FOR UPDATE', [registration.branch]);
      const [existing] = await db.execute<RowDataPacket[]>(
        'SELECT b.id FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id WHERE b.registration_id=? AND b.slot_id=? AND b.class_code=? AND s.cancelled_at IS NULL', [id, input.slot, input.classCode]);
      if (existing[0]) return { id: existing[0].id as string };
      const assignment = (await this.plan(db, id, registration)).find(({ code }) => code === input.classCode);
      if (!assignment?.instructorId || !assignment.vehicleId) throw new ConflictException('Ask your branch to assign an instructor and vehicle first.');
      if (!assignment.remaining) throw new ConflictException('Contact your branch to arrange and pay for extra lessons.');
      await this.availableSlot(db, { slot: input.slot, branch: registration.branch, instructor: assignment.instructorId,
        vehicle: assignment.vehicleId, learner: id });
      const booking = randomUUID();
      await db.execute(`INSERT INTO training_bookings (id,registration_id,class_code,slot_id,vehicle_id,booked_at)
        VALUES (?,?,?,?,?,UTC_TIMESTAMP())`, [booking, id, input.classCode, input.slot, assignment.vehicleId]);
      await bookingNotices(db, [booking], 'booked');
      return { id: booking };
    });
  }

  moveBooking(id: string, booking: string, slot: string) {
    return this.transaction(async (db) => {
      const registration = await this.registration(db, id, true);
      await this.requirePass(db, id);
      await db.execute('SELECT id FROM branches WHERE id=? FOR UPDATE', [registration.branch]);
      const [[current]] = await db.execute<RowDataPacket[]>(`
        SELECT b.slot_id AS slot, b.class_code AS classCode,
          DATE_FORMAT(s.starts_at,'%Y-%m-%d %H:%i:%s') AS startsAt,
          b.started_at IS NULL AND s.cancelled_at IS NULL AND s.starts_at>UTC_TIMESTAMP() AS movable
        FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
        WHERE b.id=? AND b.registration_id=? AND s.branch_id=? FOR UPDATE`, [booking, id, registration.branch]);
      if (!current) throw new NotFoundException('Booking not found.');
      if (current.slot === slot) return;
      if (!current.movable) throw new ConflictException('Only an upcoming lesson can be rescheduled.');
      await this.checkHandover(db, [booking]);
      const assignment = (await this.plan(db, id, registration)).find(({ code }) => code === current.classCode);
      if (!assignment?.instructorId || !assignment.vehicleId) throw new ConflictException('Ask your branch to confirm your training assignment.');
      const target = await this.availableSlot(db, { slot, branch: registration.branch, instructor: assignment.instructorId,
        vehicle: assignment.vehicleId, learner: id });
      await db.execute('UPDATE training_bookings SET slot_id=?, vehicle_id=? WHERE id=?', [slot, assignment.vehicleId, booking]);
      await db.execute(`INSERT INTO training_schedule_changes (slot_id,booking_id,moved_to_slot_id,old_starts_at,new_starts_at)
        VALUES (?,?,?,?,?)`, [current.slot, booking, slot, current.startsAt, target.startsAt]);
      await bookingNotices(db, [booking], 'rescheduled');
    });
  }

  private async checkHandover(db: PoolConnection, bookings: string[]) {
    if (!bookings.length) return;
    const [rows] = await db.query<RowDataPacket[]>(`
      SELECT id FROM vehicle_handovers WHERE booking_id IN (?) AND returned_at IS NULL
      AND (released_at IS NOT NULL OR requested_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR) LIMIT 1`, [bookings]);
    if (rows.length) throw new ConflictException('Resolve the vehicle handover before changing these lessons.');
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
        s.capacity, (SELECT COUNT(*) FROM training_bookings b WHERE b.slot_id=s.id) AS booked
        FROM training_slots s JOIN staff_accounts a ON a.id=s.instructor_id WHERE s.branch_id=? ${instructorFilter}
        AND s.starts_at>UTC_TIMESTAMP() AND s.cancelled_at IS NULL ORDER BY s.starts_at LIMIT 250`, scope),
      db.execute<RowDataPacket[]>(`SELECT ${bookingFields} ${bookingTables} WHERE s.branch_id=? ${instructorFilter}
        AND (b.completed_at IS NULL OR b.completed_at>=UTC_TIMESTAMP()-INTERVAL 30 DAY)
        ORDER BY s.starts_at DESC LIMIT 250`, scope),
      office ? db.execute<RowDataPacket[]>(`SELECT a.id,a.display_name AS name,COALESCE((SELECT JSON_ARRAYAGG(ic.class_code) FROM instructor_vehicle_classes ic WHERE ic.staff_id=a.id),JSON_ARRAY()) AS classCodes FROM staff_branches sb
        JOIN staff_accounts a ON a.id=sb.staff_id WHERE sb.branch_id=? AND a.role='instructor' ORDER BY a.display_name`, [branch]) : [[]],
      office ? db.execute<RowDataPacket[]>(`SELECT id,registration_plate AS plate,vehicle_class AS classCode
        FROM fleet_vehicles v WHERE v.archived_at IS NULL AND ${vehicleAtBranch('v','?')} AND vehicle_class IS NOT NULL ORDER BY registration_plate`, [branch]) : [[]],
    ]);
    return { slots, bookings: await this.withDrivingPeriods(bookings), instructors:instructors.map(row=>({...row,classCodes:typeof row.classCodes === 'string' ? JSON.parse(row.classCodes) : row.classCodes})), vehicles };
  }

  assign(actor: StaffIdentity, input: z.infer<typeof assignmentSchema>) {
    return this.transaction(async (db) => {
      const registration = await this.registration(db, input.registrationId, true);
      this.checkBranch(actor, registration.branch, true);
      this.checkClass(registration, input.classCode);
      const [resources] = await db.execute<RowDataPacket[]>(`SELECT a.id FROM staff_accounts a JOIN staff_branches sb ON sb.staff_id=a.id
        JOIN fleet_vehicles v ON ${vehicleAtBranch('v','sb.branch_id')}
        JOIN instructor_vehicle_classes ic ON ic.staff_id=a.id AND BINARY ic.class_code=BINARY v.vehicle_class
        WHERE sb.branch_id=? AND a.id=? AND a.role='instructor'
        AND v.id=? AND v.archived_at IS NULL AND v.vehicle_class=? LOCK IN SHARE MODE`, [registration.branch, input.instructor, input.vehicle, input.classCode]);
      if (!resources.length) throw new BadRequestException('Select an instructor and vehicle for this class at the learner’s branch.');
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
      const creditId = randomUUID();
      await db.execute(`INSERT INTO training_extra_credits
        (id,registration_id,class_code,lessons,amount_lkr,receipt_reference,recorded_by,recorded_at)
        VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP())`,
      [creditId, input.registrationId, input.classCode, input.lessons, input.amount, input.receipt, actor.id]);
      const [[totals]] = await db.execute<RowDataPacket[]>(`SELECT
        COALESCE((SELECT SUM(amount_cents) FROM learner_payments WHERE registration_id=r.id),0) AS paid,
        COALESCE((SELECT SUM(amount_lkr) FROM training_extra_credits WHERE registration_id=r.id),0) AS extraPaid,
        JSON_UNQUOTE(JSON_EXTRACT(application,'$.pricing.total')) AS fee
        FROM learner_registrations r WHERE id=?`,[input.registrationId]);
      const packagePaid = Number(totals.paid)/100;
      const balance = Math.max(0,Number(totals.fee)-packagePaid);
      await learnerNotice(db,input.registrationId,'extra_lesson_payment',`extra-lesson-payment:${creditId}`,
        extraLessonPayment(input.amount,input.lessons,packagePaid+Number(totals.extraPaid),balance));
    });
  }

  private checkClass(registration: Registration, code: string) {
    if (!registration.package?.some((item) => item.code === code)) throw new BadRequestException('This class is not on the purchased package.');
  }

  slot(actor: StaffIdentity, input: z.infer<typeof slotSchema>) {
    this.checkBranch(actor, input.branch);
    const instructor = actor.role === 'instructor' ? actor.id : input.instructor;
    if (!instructor) throw new BadRequestException('Select an instructor.');
    const time = this.futureHour(input.date, input.hour);
    return this.transaction(async (db) => {
      const [rows] = await db.execute<RowDataPacket[]>(`SELECT a.id FROM staff_accounts a JOIN staff_branches sb ON sb.staff_id=a.id
        WHERE a.id=? AND a.role='instructor' AND sb.branch_id=? FOR UPDATE`, [instructor, input.branch]);
      if (!rows.length) throw new BadRequestException('Select a branch instructor.');
      const [existing] = await db.execute<RowDataPacket[]>('SELECT branch_id AS branch, capacity FROM training_slots WHERE instructor_id=? AND open_starts_at=?', [instructor, time]);
      if (existing[0]?.branch === input.branch && existing[0]?.capacity === input.capacity) return;
      if (existing[0]?.branch === input.branch) throw new ConflictException('This hour is already published with a different capacity.');
      if (existing.length) throw new ConflictException('The instructor has this hour open at another branch.');
      await db.execute('INSERT INTO training_slots (id,branch_id,instructor_id,starts_at,capacity) VALUES (?,?,?,?,?)', [randomUUID(), input.branch, instructor, time, input.capacity]);
    });
  }

  private futureHour(date: string, hour: number) {
    const local = new Date(`${date}T${String(hour).padStart(2, '0')}:00:00+05:30`);
    if (local.getTime() <= Date.now() || local.getTime() > Date.now() + 90 * 86400000) {
      throw new BadRequestException('Choose a future time within 90 days.');
    }
    return local.toISOString().slice(0, 19).replace('T', ' ');
  }

  changeSlot(actor: StaffIdentity, id: string, move?: z.infer<typeof moveSlotSchema>, emptyOnly = false) {
    const time = move ? this.futureHour(move.date, move.hour) : null;
    return this.transaction(async (db) => {
      const [[original]] = await db.execute<RowDataPacket[]>(
        'SELECT branch_id AS branch, instructor_id AS instructor FROM training_slots WHERE id=?', [id]);
      if (!original) throw new NotFoundException('Training slot not found.');
      this.checkBranch(actor, original.branch);
      if (actor.role === 'instructor' && actor.id !== original.instructor) throw new ForbiddenException('You can only change your own slots.');
      await db.execute('SELECT id FROM staff_accounts WHERE id=? FOR UPDATE', [original.instructor]);
      await db.execute('SELECT id FROM branches WHERE id=? FOR UPDATE', [original.branch]);
      const [[slot]] = await db.execute<RowDataPacket[]>(`
        SELECT DATE_FORMAT(starts_at,'%Y-%m-%d %H:%i:%s') AS startsAt,
          starts_at>UTC_TIMESTAMP() AS upcoming, cancelled_at AS cancelled FROM training_slots WHERE id=? FOR UPDATE`, [id]);
      if (!slot) throw new NotFoundException('Training slot not found.');
      if ((!time && slot.cancelled) || (time === slot.startsAt && !slot.cancelled)) return;
      if (!slot.upcoming || slot.cancelled) throw new ConflictException('Only an upcoming slot can be changed.');
      const [bookings] = await db.execute<RowDataPacket[]>(
        'SELECT id, vehicle_id AS vehicle, started_at AS started FROM training_bookings WHERE slot_id=? FOR UPDATE', [id]);
      if (emptyOnly && bookings.length) throw new ConflictException('This slot already has a booking.');
      if (bookings.some(({ started }) => started)) throw new ConflictException('A lesson in this slot has already started.');
      await this.checkHandover(db, bookings.map(({ id }) => id));
      if (time) {
        const vehicles = [...new Set(bookings.map(({ vehicle }) => vehicle))].sort();
        if (vehicles.length) await db.query('SELECT id FROM fleet_vehicles WHERE id IN (?) ORDER BY id FOR UPDATE', [vehicles]);
        const [[occupied]] = await db.execute<RowDataPacket[]>(
          'SELECT id FROM training_slots WHERE instructor_id=? AND open_starts_at=?', [original.instructor, time]);
        if (occupied) throw new ConflictException('The instructor already has a slot at this time.');
        const [[clash]] = await db.execute<RowDataPacket[]>(`
          SELECT 1 FROM training_bookings current_booking JOIN training_bookings other
            ON (other.registration_id=current_booking.registration_id OR other.vehicle_id=current_booking.vehicle_id)
          JOIN training_slots s ON s.id=other.slot_id
          WHERE current_booking.slot_id=? AND s.id<>? AND s.starts_at=? AND s.cancelled_at IS NULL LIMIT 1`, [id, id, time]);
        if (clash) throw new ConflictException('A booked student or vehicle has another lesson at this time.');
        await db.execute('UPDATE training_slots SET starts_at=?,moved_at=UTC_TIMESTAMP() WHERE id=?', [time, id]);
      } else {
        await db.execute('UPDATE training_slots SET cancelled_at=UTC_TIMESTAMP() WHERE id=?', [id]);
      }
      await db.execute('INSERT INTO training_schedule_changes (slot_id,old_starts_at,new_starts_at,staff_id) VALUES (?,?,?,?)',
        [id, slot.startsAt, time, actor.id]);
      await bookingNotices(db, bookings.map(({ id }) => id), time ? 'rescheduled' : 'cancelled');
    });
  }

  withdraw(actor: StaffIdentity, slot: string) {
    return this.changeSlot(actor, slot, undefined, true);
  }

  recordManual(actor:StaffIdentity,input:z.infer<typeof manualSessionSchema>) {
    this.checkBranch(actor,input.branch,true);
    if (actor.role==='instructor') throw new ForbiddenException('Only the owner or assigned office staff can enter notebook lessons.');
    const sqlTime=(value:string)=>new Date(value).toISOString().slice(0,19).replace('T',' ');
    const start=new Date(input.startsAt).getTime();
    const now=Date.now();
    if (start>now || input.entries.some((entry)=>{
      const from=Date.parse(entry.startedAt),to=Date.parse(entry.completedAt);
      return from<start-15*60_000 || to<=from || to>now || to-start>24*3600_000;
    })) throw new BadRequestException('Enter actual completed lesson times within the session and before the current time.');
    const periods = input.entries.flatMap(entry => (entry.periods ?? []).map(period => ({...period,registrationId:entry.registrationId})));
    for (const entry of input.entries) {
      if (entry.periods?.some(period=>Date.parse(period.startedAt)<Date.parse(entry.startedAt) || Date.parse(period.completedAt)>Date.parse(entry.completedAt) ||
        Date.parse(period.completedAt)<=Date.parse(period.startedAt) || !entry.topics.includes(period.topic))) throw new BadRequestException('Driving periods must be within the student attendance and match lesson topics.');
    }
    if (new Set(periods.map(period=>period.id)).size!==periods.length) throw new BadRequestException('Each driving period must have a unique ID.');
    periods.sort((a,b)=>Date.parse(a.startedAt)-Date.parse(b.startedAt));
    if (periods.some((period,index)=>index>0 && Date.parse(period.startedAt)<Date.parse(periods[index-1].completedAt))) throw new ConflictException('Driving periods overlap.');
    const hash=createHash('sha256').update(JSON.stringify([actor.id,input])).digest('hex');
    return this.transaction(async(db)=>{
      const registrations = new Map<string,Registration>();
      for (const {registrationId} of [...input.entries].sort((a,b)=>a.registrationId.localeCompare(b.registrationId))) {
        const registration=await this.registration(db,registrationId,true);
        if (registration.branch!==input.branch) throw new ForbiddenException('A learner is outside this branch.');
        registrations.set(registrationId,registration);
      }
      await db.execute('SELECT id FROM staff_accounts WHERE id=? FOR UPDATE',[input.instructor]);
      await db.execute('SELECT id FROM branches WHERE id=? FOR UPDATE',[input.branch]);
      const [[prior]]=await db.execute<RowDataPacket[]>('SELECT request_hash AS hash FROM training_manual_sessions WHERE id=?',[input.id]);
      if(prior) { if(prior.hash!==hash) throw new ConflictException('This notebook submission was already used.'); return; }
      const [[instructor]]=await db.execute<RowDataPacket[]>(`SELECT a.id FROM staff_accounts a JOIN staff_branches sb ON sb.staff_id=a.id
        WHERE a.id=? AND a.role='instructor' AND sb.branch_id=?`,[input.instructor,input.branch]);
      const [[vehicle]]=await db.execute<RowDataPacket[]>(`SELECT v.vehicle_class AS classCode FROM fleet_vehicles v WHERE v.id=? AND v.archived_at IS NULL AND ${vehicleAtBranch('v','?')} FOR UPDATE`,[input.vehicle,input.branch]);
      if(!instructor || !vehicle?.classCode) throw new BadRequestException('Select a branch instructor and an eligible vehicle.');
      let [[slot]]=await db.execute<RowDataPacket[]>(`SELECT id,branch_id AS branch,capacity FROM training_slots WHERE instructor_id=? AND open_starts_at=? FOR UPDATE`,[input.instructor,sqlTime(input.startsAt)]);
      if(slot && slot.branch!==input.branch) throw new ConflictException('The instructor already has a session at another branch at this time.');
      if(!slot) {
        slot={id:randomUUID(),branch:input.branch,capacity:input.entries.length} as RowDataPacket;
        await db.execute('INSERT INTO training_slots(id,branch_id,instructor_id,starts_at,capacity) VALUES (?,?,?,?,?)',[slot.id,input.branch,input.instructor,sqlTime(input.startsAt),input.entries.length]);
      }
      const topics=await this.curriculum.topicsForCompletion(db,vehicle.classCode);
      const [existing]=await db.execute<RowDataPacket[]>(`SELECT id,CAST(registration_id AS CHAR) AS registration,vehicle_id AS vehicle,class_code AS classCode,
        DATE_FORMAT(started_at,'%Y-%m-%d %H:%i:%s') AS started,completed_at AS completed FROM training_bookings WHERE slot_id=? FOR UPDATE`,[slot.id]);
      const newCount=input.entries.filter(entry=>!existing.some(row=>row.registration===entry.registrationId)).length;
      if(existing.length+newCount>30) throw new ConflictException('A group session can contain at most 30 students.');
      if(existing.length+newCount>slot.capacity) await db.execute('UPDATE training_slots SET capacity=? WHERE id=?',[existing.length+newCount,slot.id]);
      await db.execute('INSERT INTO training_manual_sessions(id,slot_id,recorded_by,request_hash,recorded_at) VALUES (?,?,?,?,UTC_TIMESTAMP())',[input.id,slot.id,actor.id,hash]);
      for(const entry of input.entries){
        await this.requirePass(db,entry.registrationId);
        const [[pass]]=await db.execute<RowDataPacket[]>(`SELECT MIN(exam.examDate) AS passedOn FROM learner_dmt_revisions d
          JOIN JSON_TABLE(COALESCE(JSON_EXTRACT(d.details,'$.written'),JSON_ARRAY()),'$[*]' COLUMNS(examDate VARCHAR(10) PATH '$.date',result VARCHAR(16) PATH '$.result')) exam
          WHERE d.registration_id=? AND d.revision=(SELECT MAX(revision) FROM learner_dmt_revisions WHERE registration_id=?) AND exam.result='Passed'`,[entry.registrationId,entry.registrationId]);
        const actualDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',dateStyle:'short'}).format(new Date(entry.startedAt));
        if(pass?.passedOn && actualDay<pass.passedOn) throw new ConflictException('A practical lesson cannot be recorded before the learner passed the written exam.');
        const registration=registrations.get(entry.registrationId)!;
        this.checkClass(registration,vehicle.classCode);
        if(entry.topics.some(topic=>!topics.includes(topic))) throw new ConflictException('Choose current curriculum topics for the vehicle class.');
        const previous=existing.find(row=>row.registration===entry.registrationId);
        if(previous && (previous.completed || previous.vehicle!==input.vehicle || previous.classCode!==vehicle.classCode)) throw new ConflictException('A selected learner already has a completed or different booking in this session.');
        if(previous) { const [[period]]=await db.execute<RowDataPacket[]>('SELECT id FROM training_driving_periods WHERE booking_id=? LIMIT 1',[previous.id]); if(period) throw new ConflictException('This booking already has live driving periods.'); }
        if(previous?.started && previous.started.slice(0,16)!==sqlTime(entry.startedAt).slice(0,16)) throw new ConflictException('An existing scanned start time must be preserved.');
        const recordedStart=previous?.started??sqlTime(entry.startedAt);
        if(recordedStart>=sqlTime(entry.completedAt)) throw new BadRequestException('Lesson end must follow the recorded start.');
        const [[clash]]=await db.execute<RowDataPacket[]>(`SELECT b.id FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id WHERE s.cancelled_at IS NULL AND b.id<>?
          AND (b.registration_id=? OR (b.vehicle_id=? AND b.slot_id<>?))
          AND COALESCE(b.started_at,s.starts_at) < ? AND COALESCE(b.completed_at,s.starts_at+INTERVAL 1 HOUR)>? LIMIT 1`,
          [previous?.id??'',entry.registrationId,input.vehicle,slot.id,sqlTime(entry.completedAt),recordedStart]);
        if(clash) throw new ConflictException('The learner or vehicle has an overlapping lesson.');
        const booking=previous?.id??randomUUID();
        if(!previous) {
          const allowance=(await this.plan(db,entry.registrationId,registration)).find(item=>item.code===vehicle.classCode);
          if(!allowance?.remaining) throw new ConflictException('A learner has no lessons remaining for this vehicle class.');
          await db.execute('INSERT INTO training_bookings(id,registration_id,class_code,slot_id,vehicle_id,booked_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP())',[booking,entry.registrationId,vehicle.classCode,slot.id,input.vehicle]);
        }
        await db.execute('UPDATE training_bookings SET started_at=?,completed_at=?,topics=?,score=?,comments=? WHERE id=?',[recordedStart,sqlTime(entry.completedAt),JSON.stringify(entry.topics),entry.score,entry.comments||null,booking]);
        for (const period of entry.periods ?? []) {
          const periodStart=new Date(period.startedAt).toISOString().slice(0,23).replace('T',' ');
          const periodEnd=new Date(period.completedAt).toISOString().slice(0,23).replace('T',' ');
          const [[overlap]]=await db.execute<RowDataPacket[]>(`SELECT p.id FROM training_driving_periods p JOIN training_bookings b ON b.id=p.booking_id JOIN training_slots s ON s.id=b.slot_id
            WHERE (p.vehicle_id=? OR b.registration_id=? OR s.instructor_id=?) AND p.started_at<? AND (p.ended_at IS NULL OR p.ended_at>?) LIMIT 1`,
          [input.vehicle,entry.registrationId,input.instructor,periodEnd,periodStart]);
          if (overlap) throw new ConflictException('A driving period overlaps another record.');
          await db.execute('INSERT INTO training_driving_periods(id,booking_id,vehicle_id,topic,started_at,ended_at,comments,recorded_by,ended_by) VALUES (?,?,?,?,?,?,?,?,?)',
            [period.id,booking,input.vehicle,period.topic,periodStart,periodEnd,period.comments||null,actor.id,actor.id]);
        }
        await db.execute('INSERT INTO training_manual_entries(booking_id,session_id) VALUES (?,?)',[booking,input.id]);
        await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at) VALUES (?,'training.notebook_completed',?,UTC_TIMESTAMP())",[actor.id,booking]);
        await learnerNotice(db,entry.registrationId,'lesson_completed',`lesson-completed:${booking}`,lessonRecorded);
      }
    });
  }

  driving(actor: StaffIdentity, booking: string, input: z.infer<typeof drivingActionSchema>) {
    return this.transaction(async db => {
      const [[reference]] = await db.execute<RowDataPacket[]>('SELECT b.vehicle_id AS vehicle,b.registration_id AS registration,s.instructor_id AS instructor FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id WHERE b.id=?',[booking]);
      if (!reference) throw new NotFoundException('Booking not found.');
      await db.execute('SELECT id FROM learner_registrations WHERE id=? FOR UPDATE',[reference.registration]);
      await db.execute('SELECT id FROM staff_accounts WHERE id=? FOR UPDATE',[reference.instructor]);
      await db.execute('SELECT id FROM fleet_vehicles WHERE id=? FOR UPDATE',[reference.vehicle]);
      const [[row]] = await db.execute<RowDataPacket[]>(`SELECT b.vehicle_id AS vehicle,CAST(b.registration_id AS CHAR) AS registration,
        b.class_code AS classCode,b.started_at AS started,b.completed_at AS completed,s.branch_id AS branch,
        s.instructor_id AS instructor,s.cancelled_at AS cancelled,
        UTC_TIMESTAMP() BETWEEN s.starts_at-INTERVAL 15 MINUTE AND s.starts_at+INTERVAL 1 HOUR AS canStart
        FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id WHERE b.id=? FOR UPDATE`,[booking]);
      this.checkBranch(actor,row.branch);
      if (actor.role !== 'owner' && (actor.role !== 'instructor' || actor.id !== row.instructor)) throw new ForbiddenException('Only the assigned instructor or owner can record driving.');
      if (row.cancelled) throw new ConflictException('This booking is cancelled.');
      const [periods] = await db.execute<RowDataPacket[]>('SELECT id,topic,ended_at AS ended FROM training_driving_periods WHERE booking_id=? ORDER BY started_at FOR UPDATE',[booking]);
      const matching = input.action==='finish' ? undefined : periods.find(period=>period.id===input.id);
      if (input.action==='start' && matching && matching.topic===input.topic) return;
      if (input.action==='stop' && matching?.ended) return;
      if (input.action==='finish' && row.completed && periods.length) return;
      if (row.completed) throw new ConflictException('This booking is completed.');
      if (input.action==='start') {
        if (!row.started && !row.canStart) throw new ConflictException('Start driving during the booked session.');
        if (row.started && !periods.length) throw new ConflictException('Finish the existing QR attendance record before using driving periods.');
        if (!(await this.curriculum.topicsForCompletion(db,row.classCode)).includes(input.topic)) throw new BadRequestException('Choose a current lesson topic.');
        const [[active]] = await db.execute<RowDataPacket[]>(`SELECT p.id FROM training_driving_periods p JOIN training_bookings b ON b.id=p.booking_id
          JOIN training_slots s ON s.id=b.slot_id WHERE p.ended_at IS NULL AND
          (p.vehicle_id=? OR b.registration_id=? OR s.instructor_id=?) LIMIT 1`,[row.vehicle,row.registration,row.instructor]);
        if (active) throw new ConflictException('Stop the active driver before starting another driving period.');
        const [[legacy]] = await db.execute<RowDataPacket[]>(`SELECT b.id FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
          WHERE b.id<>? AND b.started_at IS NOT NULL AND b.completed_at IS NULL AND s.cancelled_at IS NULL
          AND (b.vehicle_id=? OR b.registration_id=? OR s.instructor_id=?)
          AND NOT EXISTS (SELECT 1 FROM training_driving_periods p WHERE p.booking_id=b.id) LIMIT 1`,[booking,row.vehicle,row.registration,row.instructor]);
        if (legacy) throw new ConflictException('An existing QR attendance record is open.');

        await db.execute('INSERT INTO training_driving_periods(id,booking_id,vehicle_id,topic,started_at,recorded_by) VALUES (?,?,?,?,UTC_TIMESTAMP(3),?)',[input.id,booking,row.vehicle,input.topic,actor.id]);
        await db.execute('UPDATE training_bookings SET started_at=COALESCE(started_at,UTC_TIMESTAMP()) WHERE id=?',[booking]);
      } else if (input.action==='stop') {
        if (!matching) throw new ConflictException('No matching driving period.');
        await db.execute('UPDATE training_driving_periods SET ended_at=UTC_TIMESTAMP(3),comments=?,ended_by=? WHERE id=?',[input.comments||null,actor.id,input.id]);
      } else {
        if (!periods.length || periods.some(period=>!period.ended)) throw new ConflictException('Stop all driving periods before completing the lesson.');
        await db.execute('UPDATE training_bookings SET completed_at=UTC_TIMESTAMP(),topics=?,score=?,comments=? WHERE id=?',
          [JSON.stringify([...new Set(periods.map(period=>period.topic))]),input.score,input.comments||null,booking]);
        await learnerNotice(db,row.registration,'lesson_completed',`lesson-completed:${booking}`,lessonCompleted);
      }
      await db.execute('INSERT INTO staff_audit(actor_id,action,target_id,occurred_at) VALUES (?,?,?,UTC_TIMESTAMP())',[actor.id,`training.driving_${input.action}`,booking]);
    });
  }

  scan(actor: StaffIdentity, booking: string, input: z.infer<typeof scanSchema>) {
    return this.transaction(async (db) => {
      const [rows] = await db.execute<RowDataPacket[]>(`SELECT CAST(b.registration_id AS CHAR) AS registration, b.started_at AS started, b.completed_at AS completed, b.class_code AS classCode, s.branch_id AS branch,
        s.instructor_id AS instructor, s.cancelled_at AS cancelled, UTC_TIMESTAMP() BETWEEN s.starts_at-INTERVAL 15 MINUTE AND s.starts_at+INTERVAL 1 HOUR AS canStart,
        EXISTS(SELECT 1 FROM student_accounts sa WHERE sa.registration_id=b.registration_id AND sa.digital_id=?) AS valid
        FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id JOIN fleet_vehicles v ON v.id=b.vehicle_id AND v.archived_at IS NULL WHERE b.id=? FOR UPDATE`, [input.qr.slice('ruwansiri:student:'.length), booking]);
      const row = rows[0];
      if (!row) throw new NotFoundException('Booking not found.');
      this.checkBranch(actor, row.branch);
      if (actor.role !== 'owner' && (actor.role !== 'instructor' || actor.id !== row.instructor)) {
        throw new ForbiddenException('Only the booked instructor or owner can record attendance.');
      }
      const [[period]] = await db.execute<RowDataPacket[]>('SELECT id FROM training_driving_periods WHERE booking_id=? LIMIT 1',[booking]);
      if (period) throw new ConflictException('Use driving periods to finish this lesson.');
      if (row.cancelled || row.completed || (input.action === 'start' ? row.started || !row.canStart : !row.started) || !row.valid) {
        throw new ConflictException('Check the lesson status and scan the digital ID of the booked student.');
      }
      if (input.action === 'start') {
        await db.execute('UPDATE training_bookings SET started_at=UTC_TIMESTAMP() WHERE id=?', [booking]);
      } else {
        const topics = await this.curriculum.topicsForCompletion(db, row.classCode);
        if (input.topics.some((topic) => !topics.includes(topic))) {
          throw new ConflictException('Select current curriculum topics for this vehicle class.');
        }
        await db.execute(`UPDATE training_bookings SET completed_at=UTC_TIMESTAMP(),topics=?,score=?,comments=?
          WHERE id=?`, [JSON.stringify(input.topics), input.score, input.comments || null, booking]);
        await learnerNotice(db,row.registration,'lesson_completed',`lesson-completed:${booking}`,
          lessonCompleted);
      }
      await db.execute('INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,?,?,UTC_TIMESTAMP())',
        [actor.id, `training.${input.action}`, booking]);
    });
  }
}
