import { vehicleBranchScope } from '../fleet/branch-availability';
import { hasOverdueInstalment } from '../registration/payment-due';
import { ForbiddenException, Injectable } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import type { StaffIdentity } from './repository';

export const overviewQuery = z.object({
  branch: z.uuid().optional(),
  days: z.enum(['7', '30', '90']).default('30').transform(Number),
}).strict();

type Activity = RowDataPacket & { branch: string; day: string; metric: 'registrations' | 'completed'; count: number };
type Summary = RowDataPacket & {
  bookingsToday: number; inProgress: number; upcoming: number; handoversWaiting: number; vehiclesOut: number;
  overduePayments: number; vehicles: number; cardsPending: number; writtenScheduled: number; practicalScheduled: number;
};

const colombo = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit' });

@Injectable()
export class StaffOverview {
  constructor(private readonly connections: Connections) {}

  async read(actor: StaffIdentity, { branch, days }: z.infer<typeof overviewQuery>) {
    if (branch && actor.role !== 'owner' && actor.role !== 'main_office' && !actor.branchIds.includes(branch)) {
      throw new ForbiddenException('This branch is outside your workspace.');
    }
    const branches = actor.role === 'owner' ? branch ? [branch] : null : branch ? actor.branchIds.filter(id => id === branch) : actor.branchIds;
    const studentBranches = actor.role === 'main_office' ? branch ? [branch] : null : branches;
    const allowed = JSON.stringify(branches ?? []);
    const instructor = actor.role === 'instructor' ? actor.id : null;
    const today = colombo.format(new Date());
    const first = new Date(Date.parse(today) - (days - 1) * 86400000).toISOString().slice(0, 10);
    const start = new Date(today + 'T00:00:00+05:30').toISOString().slice(0,19).replace('T',' ');
    const startPeriod = new Date(first + 'T00:00:00+05:30').toISOString().slice(0,19).replace('T',' ');
    const canViewLearners = instructor === null;
    const canViewExams = actor.role === 'owner' || actor.role === 'main_office';
    const scope = `WITH allowed AS (
      SELECT b.id FROM branches b WHERE ?=1 OR b.id IN (
        SELECT CAST(ids.id AS BINARY) FROM JSON_TABLE(?, '$[*]' COLUMNS(id CHAR(36) PATH '$')) ids
      )
    ), student_allowed AS (
      SELECT b.id FROM branches b WHERE ?=1 OR b.id IN (
        SELECT CAST(ids.id AS BINARY) FROM JSON_TABLE(?, '$[*]' COLUMNS(id CHAR(36) PATH '$')) ids
      )
    )`;
    const db = this.connections.mysql;
    const [[activity], [rows]] = await Promise.all([
      db.execute<Activity[]>(`${scope}
        SELECT branch, day, metric, COUNT(*) AS count FROM (
          SELECT r.branch_id AS branch, DATE_FORMAT(r.registered_on,'%Y-%m-%d') AS day, 'registrations' AS metric
          FROM learner_registrations r JOIN student_allowed a ON a.id=r.branch_id WHERE ?=1 AND r.registered_on BETWEEN ? AND ?
          UNION ALL
          SELECT s.branch_id, DATE_FORMAT(b.completed_at + INTERVAL 330 MINUTE,'%Y-%m-%d'), 'completed'
          FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id JOIN allowed a ON a.id=s.branch_id
          WHERE b.completed_at>=? AND b.completed_at<DATE_ADD(?, INTERVAL 1 DAY) AND (? IS NULL OR s.instructor_id=?)
        ) activity GROUP BY branch, day, metric ORDER BY day`,
      [branches === null, allowed, studentBranches === null, JSON.stringify(studentBranches ?? []), canViewLearners, first, today, startPeriod, start, instructor, instructor]),
      db.execute<Summary[]>(`${scope},
        bookings AS (
          SELECT s.starts_at, b.started_at, b.completed_at FROM training_slots s
          JOIN training_bookings b ON b.slot_id=s.id JOIN allowed a ON a.id=s.branch_id
          WHERE s.cancelled_at IS NULL AND (? IS NULL OR s.instructor_id=?)
        ), handovers AS (
          SELECT h.released_at,h.requested_at FROM vehicle_handovers h JOIN allowed a ON a.id=h.branch_id
          WHERE h.returned_at IS NULL AND (? IS NULL OR h.driver_id=?)
        ), exams AS (
          SELECT CAST(j.examDate AS DATE) AS examDate, j.result, j.kind
          FROM learner_registrations r JOIN student_allowed a ON a.id=r.branch_id
          JOIN learner_dmt_revisions d ON d.registration_id=r.id AND d.revision=(
            SELECT MAX(latest.revision) FROM learner_dmt_revisions latest WHERE latest.registration_id=r.id
          )
          JOIN JSON_TABLE(JSON_ARRAY(JSON_EXTRACT(d.details,'$.written'),JSON_EXTRACT(d.details,'$.practical')), '$[*]'
            COLUMNS(kind FOR ORDINALITY, NESTED PATH '$[*]' COLUMNS(examDate VARCHAR(10) PATH '$.date', result VARCHAR(20) PATH '$.result'))) j
          WHERE ?=1
        )
        SELECT
          (SELECT COUNT(*) FROM bookings WHERE starts_at>=? AND starts_at<DATE_ADD(?, INTERVAL 1 DAY)) AS bookingsToday,
          (SELECT COUNT(*) FROM bookings WHERE started_at IS NOT NULL AND completed_at IS NULL) AS inProgress,
          (SELECT COUNT(*) FROM bookings WHERE starts_at>=UTC_TIMESTAMP() AND starts_at<UTC_TIMESTAMP()+INTERVAL 7 DAY AND completed_at IS NULL) AS upcoming,
          (SELECT COUNT(*) FROM handovers WHERE released_at IS NULL AND requested_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR) AS handoversWaiting,
          (SELECT COUNT(*) FROM handovers WHERE released_at IS NOT NULL) AS vehiclesOut,
          (SELECT COUNT(*) FROM learner_registrations r JOIN student_allowed a ON a.id=r.branch_id WHERE ?=1 AND ${hasOverdueInstalment}) AS overduePayments,
          (SELECT COUNT(*) FROM fleet_vehicles v WHERE v.archived_at IS NULL AND ?=1 AND ${vehicleBranchScope('v','fleet_scope.id IN (SELECT id FROM allowed)')}) AS vehicles,
          (SELECT COUNT(*) FROM learner_registrations r JOIN student_allowed a ON a.id=r.branch_id WHERE ?=1 AND r.card_issued_at IS NULL) AS cardsPending,
          (SELECT COUNT(*) FROM exams WHERE kind=1 AND result='Scheduled' AND examDate BETWEEN ? AND DATE_ADD(?, INTERVAL 6 DAY)) AS writtenScheduled,
          (SELECT COUNT(*) FROM exams WHERE kind=2 AND result='Scheduled' AND examDate BETWEEN ? AND DATE_ADD(?, INTERVAL 6 DAY)) AS practicalScheduled`,
      [branches === null, allowed, studentBranches === null, JSON.stringify(studentBranches ?? []), instructor, instructor, instructor, instructor, canViewExams, start, start, canViewExams, canViewLearners,
        canViewLearners, today, today, today, today]),
    ]);
    return { first, today, days, activity, summary: rows[0] };
  }
}
