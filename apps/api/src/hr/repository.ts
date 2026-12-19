import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import { calculatePay, monthWindow, summarizeAttendance, type Shift } from './calculation';
import { defaultPolicy, type Adjustment, type Policy, type Profile } from './contracts';

type AccountRow = RowDataPacket & { id: string; name: string; role: string; branches: string | null; settings: Profile | null; effectiveMonth: string | null; revision: number | null };
type PolicyRow = RowDataPacket & { settings: Policy; effectiveMonth: string; revision: number };
type PayrollStatus = 'draft' | 'finalized' | 'paid';
type PayrollLine = {
  id: string; name: string; role: string; branches: string | null; profile: Profile; profileEffectiveMonth: string | null;
  profileRevision: number | null; attendance: ReturnType<typeof summarizeAttendance>; shiftIds: string[];
  adjustment?: Adjustment; pay: ReturnType<typeof calculatePay>; issues: string[];
};
type Snapshot = { policy: Policy; policyVersion: { month: string; revision: number }; lines: PayrollLine[]; missing: { id: string; name: string }[] };
type PayrollRow = RowDataPacket & {
  id: string; status: PayrollStatus; revision: number; snapshot: Snapshot; updatedAt: string;
  finalizedAt: string | null; paidAt: string | null; paymentReference: string | null;
};

@Injectable()
export class HrRepository {
  constructor(private readonly connections: Connections) {}

  async workspace(month: string) {
    const db = this.connections.mysql;
    const [policy, employees, run, [history], [audit]] = await Promise.all([
      this.policy(db, month),
      this.employees(db, month),
      this.run(db, month),
      db.query<RowDataPacket[]>(`SELECT pay_month AS month,status,revision,updated_at AS updatedAt FROM hr_payroll ORDER BY pay_month DESC LIMIT 36`),
      db.execute<RowDataPacket[]>(`SELECT a.action,a.subject_id AS subjectId,s.display_name AS actor,a.occurred_at AS occurredAt
        FROM hr_payroll_audit a JOIN staff_accounts s ON s.id=a.actor_id WHERE a.pay_month=? ORDER BY a.id DESC LIMIT 100`, [month]),
    ]);
    return { policy: policy ?? { settings: defaultPolicy, effectiveMonth: null, revision: 0 }, employees, run, history, audit };
  }

  async savePolicy(month: string, revision: number, settings: Policy, actor: string) {
    await this.transaction(async (db) => {
      const [rows] = await db.execute<PolicyRow[]>('SELECT revision FROM hr_payroll_policies WHERE effective_month=? FOR UPDATE', [month]);
      this.checkRevision(rows[0]?.revision, revision);
      if (revision === 0) {
        await db.execute('INSERT INTO hr_payroll_policies (effective_month,settings,updated_by) VALUES (?,?,?)', [month, JSON.stringify(settings), actor]);
      } else {
        await db.execute('UPDATE hr_payroll_policies SET settings=?,revision=revision+1,updated_by=? WHERE effective_month=?', [JSON.stringify(settings), actor, month]);
      }
      await this.audit(db, actor, month, 'policy.saved');
    });
  }

  async saveProfile(month: string, staffId: string, revision: number, settings: Profile, actor: string) {
    await this.transaction(async (db) => {
      const [[employee]] = await db.execute<RowDataPacket[]>('SELECT id FROM staff_accounts WHERE id=? FOR UPDATE', [staffId]);
      if (!employee) throw new NotFoundException('Employee not found.');
      const [[row]] = await db.execute<RowDataPacket[]>('SELECT revision FROM hr_employee_pay WHERE staff_id=? AND effective_month=? FOR UPDATE', [staffId, month]);
      this.checkRevision(row?.revision, revision);
      if (revision === 0) {
        await db.execute('INSERT INTO hr_employee_pay (staff_id,effective_month,settings,updated_by) VALUES (?,?,?,?)', [staffId, month, JSON.stringify(settings), actor]);
      } else {
        await db.execute(`UPDATE hr_employee_pay SET settings=?,revision=revision+1,updated_by=?
          WHERE staff_id=? AND effective_month=?`, [JSON.stringify(settings), actor, staffId, month]);
      }
      await this.audit(db, actor, month, 'employee.saved', staffId);
    });
  }

  async saveDraft(month: string, revision: number, adjustments: Adjustment[], actor: string) {
    await this.transaction(async (db) => {
      const run = await this.run(db, month, true);
      this.checkRevision(run?.revision, revision);
      if (run && run.status !== 'draft') throw new ConflictException('This payroll is locked.');
      const policy = await this.policy(db, month);
      if (!policy) throw new BadRequestException('Save payroll settings before generating a draft.');
      const employees = await this.employees(db, month);
      const enrolled = employees.filter((employee) => employee.settings?.enrolled);
      const byStaff = new Map(adjustments.map((adjustment) => [adjustment.staffId, adjustment]));
      if (adjustments.some((adjustment) => !enrolled.some(({ id }) => id === adjustment.staffId))) {
        throw new BadRequestException('Payroll adjustments must belong to enrolled employees.');
      }
      const { start, end } = monthWindow(month);
      const [shifts] = await db.execute<(RowDataPacket & { staffId: string; shiftId: string; started: string; ended: string | null })[]>(
        `SELECT e.staff_id AS staffId, CAST(e.id AS CHAR) AS shiftId,
          DATE_FORMAT(e.checked_in_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS started,
          DATE_FORMAT(e.checked_out_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS ended
          FROM employee_shifts e WHERE e.checked_in_at < ? AND (e.checked_out_at IS NULL OR e.checked_out_at > ?)
          ORDER BY e.staff_id,e.checked_in_at`, [this.utc(end), this.utc(start)]);
      const staffShifts = new Map<string, (Shift & { id: string })[]>();
      for (const shift of shifts) {
        const items = staffShifts.get(shift.staffId) ?? [];
        items.push({ id: shift.shiftId, start: Date.parse(shift.started), end: shift.ended ? Date.parse(shift.ended) : null });
        staffShifts.set(shift.staffId, items);
      }
      const lines: PayrollLine[] = enrolled.map((employee) => {
        const profile = employee.settings!;
        const source = staffShifts.get(employee.id) ?? [];
        const attendance = summarizeAttendance(source, start, end, profile.workMinutes ?? policy.settings.workMinutes, policy.settings.breakMinutes);
        const adjustment = byStaff.get(employee.id);
        const pay = calculatePay(profile, policy.settings, attendance, adjustment);
        const issues: string[] = [];
        if (!adjustment) issues.push('Review APIT and record the approved amount, including zero.');
        if (pay.net < 0) issues.push('Deductions exceed earnings.');
        if ((adjustment?.unpaidDays ?? 0) > (profile.payBasis === 'monthly' ? policy.settings.monthlyWorkDays : 0)) issues.push('Review unpaid days for this pay basis.');
        const timeBased = profile.payBasis !== 'monthly' || profile.overtime;
        const timeReviewed = (profile.payBasis !== 'daily' || adjustment?.paidDays != null)
          && (profile.payBasis !== 'hourly' || adjustment?.paidMinutes != null)
          && (!profile.overtime || adjustment?.overtimeMinutes != null);
        if (timeBased && !timeReviewed && (!attendance.days || attendance.openShifts || attendance.overlappingShifts)) {
          issues.push('Review missing, open or overlapping attendance and enter approved time.');
        }
        return { id: employee.id, name: employee.name, role: employee.role, branches: employee.branches, profile,
          profileEffectiveMonth: employee.effectiveMonth, profileRevision: employee.revision,
          attendance, shiftIds: source.map(({ id }) => id), adjustment, pay, issues };
      });
      const snapshot: Snapshot = { policy: policy.settings, policyVersion: { month: policy.effectiveMonth, revision: policy.revision }, lines,
        missing: employees.filter(({ settings, role }) => !settings && role !== 'owner').map(({ id, name }) => ({ id, name })) };
      const id = run?.id ?? crypto.randomUUID();
      if (run) {
        await db.execute('UPDATE hr_payroll SET snapshot=?,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?',
          [JSON.stringify(snapshot), actor, id]);
      } else {
        await db.execute('INSERT INTO hr_payroll (id,pay_month,snapshot,updated_by,updated_at) VALUES (?,?,?,?,UTC_TIMESTAMP())', [id, month, JSON.stringify(snapshot), actor]);
      }
      await this.audit(db, actor, month, 'payroll.calculated', id);
    });
  }

  async transition(month: string, revision: number, actor: string, reference?: string) {
    await this.transaction(async (db) => {
      const run = await this.run(db, month, true);
      if (!run) throw new NotFoundException('Payroll run not found.');
      this.checkRevision(run.revision, revision);
      if (reference !== undefined) {
        if (run.status !== 'finalized') throw new ConflictException('Finalize this payroll before recording payment.');
        await db.execute(`UPDATE hr_payroll SET status='paid',paid_at=UTC_TIMESTAMP(),payment_reference=?,
          revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?`, [reference, actor, run.id]);
        await this.audit(db, actor, month, 'payroll.paid', run.id);
        return;
      }
      if (run.status !== 'draft') throw new ConflictException('This payroll is locked.');
      if (Date.now() < monthWindow(month).end) throw new BadRequestException('Finalize payroll after the pay month closes.');
      if (Date.parse(run.updatedAt) < monthWindow(month).end) {
        throw new BadRequestException('Recalculate this draft after the pay month closes to include the complete attendance period.');
      }
      if (!run.snapshot.lines.length || run.snapshot.missing.length || run.snapshot.lines.some(({ issues }) => issues.length)) {
        throw new BadRequestException('Resolve missing pay profiles and payroll exceptions before finalizing.');
      }
      const policy = await this.policy(db, month);
      const current = await this.employees(db, month);
      const active = current.filter(({ settings }) => settings?.enrolled);
      const versions = new Map(run.snapshot.lines.map((line) => [line.id, line]));
      if (policy?.effectiveMonth !== run.snapshot.policyVersion.month || policy?.revision !== run.snapshot.policyVersion.revision
        || current.some(({ settings, role }) => !settings && role !== 'owner') || active.length !== run.snapshot.lines.length
        || active.some((employee) => {
          const saved = versions.get(employee.id);
          return saved?.profileRevision !== employee.revision || saved?.profileEffectiveMonth !== employee.effectiveMonth;
        })) {
        throw new ConflictException('Pay settings changed. Recalculate payroll before finalizing.');
      }
      await db.execute(`UPDATE hr_payroll SET status='finalized',finalized_at=UTC_TIMESTAMP(),revision=revision+1,
        updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?`, [actor, run.id]);
      await this.audit(db, actor, month, 'payroll.finalized', run.id);
    });
  }

  private employees(db: Connections['mysql'] | PoolConnection, month: string) {
    return db.execute<AccountRow[]>(`SELECT s.id,s.display_name AS name,s.role,p.settings,p.effective_month AS effectiveMonth,p.revision,
      (SELECT GROUP_CONCAT(b.name ORDER BY b.name SEPARATOR ', ') FROM staff_branches sb JOIN branches b ON b.id=sb.branch_id WHERE sb.staff_id=s.id) AS branches
      FROM staff_accounts s LEFT JOIN hr_employee_pay p ON p.staff_id=s.id AND p.effective_month=(
        SELECT MAX(v.effective_month) FROM hr_employee_pay v WHERE v.staff_id=s.id AND v.effective_month<=?)
      WHERE s.created_at<? ORDER BY s.display_name,s.id`, [month, this.utc(monthWindow(month).end)]).then(([rows]) => rows);
  }

  private async policy(db: Connections['mysql'] | PoolConnection, month: string) {
    const [[row]] = await db.execute<PolicyRow[]>(`SELECT settings,effective_month AS effectiveMonth,revision FROM hr_payroll_policies
      WHERE effective_month<=? ORDER BY effective_month DESC LIMIT 1`, [month]);
    return row ?? null;
  }

  private async run(db: Connections['mysql'] | PoolConnection, month: string, lock = false) {
    const [[row]] = await db.execute<PayrollRow[]>(`SELECT id,status,revision,snapshot,payment_reference AS paymentReference,
      DATE_FORMAT(updated_at,'%Y-%m-%dT%H:%i:%sZ') AS updatedAt, finalized_at AS finalizedAt, paid_at AS paidAt
      FROM hr_payroll WHERE pay_month=? ${lock ? 'FOR UPDATE' : ''}`, [month]);
    return row ?? null;
  }

  private utc(timestamp: number) {
    return new Date(timestamp).toISOString().slice(0, 19).replace('T', ' ');
  }

  private checkRevision(current: number | undefined, submitted: number) {
    if ((current ?? 0) !== submitted) throw new ConflictException('This record changed. Reload payroll before saving again.');
  }

  private audit(db: PoolConnection, actor: string, month: string, action: string, subject?: string) {
    return db.execute('INSERT INTO hr_payroll_audit (actor_id,pay_month,subject_id,action,occurred_at) VALUES (?,?,?,?,UTC_TIMESTAMP())',
      [actor, month, subject ?? null, action]);
  }

  private async transaction(work: (db: PoolConnection) => Promise<void>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await work(db);
      await db.commit();
    } catch (error) {
      await db.rollback();
      const code = (error as { code?: string } | null)?.code;
      if (code === 'ER_DUP_ENTRY' || code === 'ER_LOCK_DEADLOCK') {
        throw new ConflictException('Another payroll update is in progress. Reload and try again.');
      }
      throw error;
    } finally {
      db.release();
    }
  }
}
