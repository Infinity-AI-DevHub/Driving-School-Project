import { recordOwnerContactEdit } from '../auth/contact-history';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import type { InstructorTitle, StaffEdit, StaffInput, StaffRole, StudentDirectoryQuery } from './contracts';

export interface StaffIdentity {
  id: string;
  email: string;
  mobile?: string|null;
  mustChangePassword?: boolean|number;
  capturedPortrait?:boolean|number;
  displayName: string;
  role: StaffRole;
  instructorTitle: InstructorTitle | null;
  branchIds: string[];
  classCodes?: string[];
}

type StaffRow = Omit<StaffIdentity, 'branchIds'> & RowDataPacket;
type Credential = StaffRow & { passwordHash: string; mobile:string|null };
type BranchRow = RowDataPacket & { id: string; name: string };
type BranchIdRow = RowDataPacket & { branchId: string };
type AssignmentRow = BranchIdRow & { staffId: string };

const identityColumns = `a.id, a.email, a.display_name AS displayName, a.role,
  CASE WHEN a.role='instructor' THEN COALESCE(a.instructor_title, 'instructor') END AS instructorTitle`;

@Injectable()
export class StaffRepository {
  constructor(private readonly connections: Connections) {}

  async findCredential(email: string) {
    const [rows] = await this.connections.mysql.execute<Credential[]>(
      `SELECT ${identityColumns}, a.password_hash AS passwordHash,a.mobile FROM staff_accounts a WHERE a.email = ?`, [email],
    );
    return rows[0];
  }

  async findSession(tokenHash: string): Promise<StaffIdentity | null> {
    const [rows] = await this.connections.mysql.execute<StaffRow[]>(
      `SELECT ${identityColumns},a.mobile,a.must_change_password AS mustChangePassword,a.portrait_jpeg IS NOT NULL AS capturedPortrait
       FROM staff_sessions s JOIN staff_accounts a ON a.id = s.staff_id
       WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()`, [tokenHash],
    );
    const account = rows[0];
    if (!account) return null;

    const [branches] = await this.connections.mysql.execute<BranchIdRow[]>(
      'SELECT branch_id AS branchId FROM staff_branches WHERE staff_id = ?', [account.id],
    );
    return { ...account, branchIds: branches.map(({ branchId }) => branchId) };
  }

  async startSession(staffId: string, tokenHash: string, durationSeconds: number, email: string, passwordHash: string, mobile:string) {
    await this.connections.mysql.execute(
      'DELETE FROM staff_sessions WHERE expires_at <= UTC_TIMESTAMP() LIMIT 100',
    );
    const [result] = await this.connections.mysql.execute<ResultSetHeader>(
      `INSERT INTO staff_sessions (token_hash, staff_id, expires_at)
       SELECT ?, id, TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP()) FROM staff_accounts WHERE id=? AND email=? AND password_hash=? AND mobile=?`,
      [tokenHash, durationSeconds, staffId, email, passwordHash,mobile],
    );
    return result.affectedRows === 1;
  }

  async revokeSession(tokenHash: string) {
    await this.connections.mysql.execute('DELETE FROM staff_sessions WHERE token_hash = ?', [tokenHash]);
  }

  async listStaff(): Promise<StaffIdentity[]> {
    const [[accounts], [assignments], [classes]] = await Promise.all([
      this.connections.mysql.query<StaffRow[]>(`SELECT ${identityColumns},a.mobile,a.must_change_password AS mustChangePassword,a.portrait_jpeg IS NOT NULL AS capturedPortrait FROM staff_accounts a ORDER BY a.display_name, a.id`),
      this.connections.mysql.query<AssignmentRow[]>('SELECT staff_id AS staffId, branch_id AS branchId FROM staff_branches'),
      this.connections.mysql.query<(RowDataPacket & {staffId:string;code:string})[]>('SELECT staff_id AS staffId,class_code AS code FROM instructor_vehicle_classes ORDER BY class_code'),
    ]);
    const branchesByStaff = new Map<string, string[]>();
    for (const { staffId, branchId } of assignments) {
      const branchIds = branchesByStaff.get(staffId) ?? [];
      branchIds.push(branchId);
      branchesByStaff.set(staffId, branchIds);
    }
    return accounts.map((account) => ({ ...account, branchIds: branchesByStaff.get(account.id) ?? [], classCodes:classes.filter(item=>item.staffId===account.id).map(item=>item.code) }));
  }

  async listVehicleClasses() {
    const [rows] = await this.connections.mysql.query<(RowDataPacket & { code:string;label:string;active:number })[]>(
      'SELECT code,label,active FROM pricing_vehicle_classes ORDER BY code',
    );
    return rows;
  }

  private async saveInstructorClasses(db:PoolConnection,id:string,codes:string[]) {
    if (!codes.length) throw new BadRequestException('Select at least one vehicle class.');
    const [valid] = await db.query<(RowDataPacket & {code:string})[]>(`
      SELECT c.code FROM pricing_vehicle_classes c
      WHERE c.code IN (?) AND (c.active=TRUE OR EXISTS (
        SELECT 1 FROM instructor_vehicle_classes ic WHERE ic.staff_id=? AND ic.class_code=c.code
      )) LOCK IN SHARE MODE`,[codes,id]);
    if (codes.some(code=>!valid.some(item=>item.code===code))) throw new BadRequestException('Select valid vehicle classes.');
    const [assigned] = await db.execute<(RowDataPacket & {code:string})[]>(
      'SELECT DISTINCT class_code AS code FROM training_assignments WHERE instructor_id=?',[id]);
    if (assigned.some(item=>!codes.includes(item.code))) {
      throw new ConflictException('Reassign students in a vehicle class before removing it from this instructor.');
    }
    await db.execute('DELETE FROM instructor_vehicle_classes WHERE staff_id=?',[id]);
    await db.query('INSERT INTO instructor_vehicle_classes (staff_id,class_code) VALUES ?',[codes.map(code=>[id,code])]);
  }

  async listBranches(actor: StaffIdentity, studentOperations = false) {
    if (actor.role === 'owner' || (studentOperations && actor.role === 'main_office')) {
      const [rows] = await this.connections.mysql.query<BranchRow[]>('SELECT id, name FROM branches ORDER BY name');
      return rows;
    }
    const [rows] = await this.connections.mysql.execute<BranchRow[]>(
      'SELECT b.id, b.name FROM branches b JOIN staff_branches sb ON b.id = sb.branch_id WHERE sb.staff_id = ? ORDER BY b.name',
      [actor.id],
    );
    return rows;
  }

  async createBranch(name: string, actorId: string) {
    const id = randomUUID();
    await this.transaction(async (db) => {
      await db.execute('INSERT INTO branches (id, name) VALUES (?, ?)', [id, name]);
      await this.audit(db, actorId, 'branch.created', id);
    });
    return { id, name };
  }

  async createStaff(input: Omit<StaffInput, 'password'>, passwordHash: string, actorId: string) {
    const id = randomUUID();
    await this.transaction(async (db) => {
      await this.insertAccount(db, id, input, passwordHash,true);
      for (const branchId of input.branchIds) {
        await db.execute('INSERT INTO staff_branches (staff_id, branch_id) VALUES (?, ?)', [id, branchId]);
      }
      if (input.role === 'instructor') await this.saveInstructorClasses(db,id,input.classCodes ?? []);
      await this.audit(db, actorId, 'staff.created', id);
    });
    return { id, ...input, mustChangePassword:true, instructorTitle: input.role === 'instructor' ? input.instructorTitle ?? 'instructor' : null };
  }

  async updateStaff(id: string, input: StaffEdit, actor: string) {
    const instructorTitle = input.role === 'instructor' ? input.instructorTitle ?? 'instructor' : null;
    await this.transaction(async (db) => {
      const [accounts] = await db.execute<(RowDataPacket & { id: string; role: StaffRole; email: string; mobile:string|null })[]>(
        'SELECT id,role,email,mobile FROM staff_accounts WHERE id IN (?,?) ORDER BY id FOR UPDATE', [id, actor],
      );
      if (accounts.find((account) => account.id === actor)?.role !== 'owner') throw new ForbiddenException('Owner access is required.');
      const current = accounts.find((account) => account.id === id);
      if (!current) throw new NotFoundException('Staff account not found.');
      if (id === actor && input.role !== 'owner') throw new ForbiddenException('You must retain access to your owner account.');
      const [branches] = await db.execute<BranchIdRow[]>(
        'SELECT branch_id AS branchId FROM staff_branches WHERE staff_id=?', [id],
      );
      const previousBranches = branches.map(({ branchId }) => branchId);
      const removed = previousBranches.filter((branch) => !input.branchIds.includes(branch));
      const added = input.branchIds.filter((branch) => !previousBranches.includes(branch));
      if (removed.length || (current.role === 'instructor' && input.role !== 'instructor')) {
        const [work] = await db.execute<BranchIdRow[]>(`
          SELECT r.branch_id AS branchId FROM training_assignments t JOIN learner_registrations r ON r.id=t.registration_id WHERE t.instructor_id=?
          UNION SELECT s.branch_id FROM training_slots s LEFT JOIN training_bookings b ON b.slot_id=s.id
            WHERE s.instructor_id=? AND s.cancelled_at IS NULL AND ((b.id IS NULL AND s.starts_at>UTC_TIMESTAMP()) OR (b.id IS NOT NULL AND b.completed_at IS NULL AND (s.starts_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR OR b.started_at IS NOT NULL)))
          UNION SELECT h.branch_id FROM vehicle_handovers h WHERE h.driver_id=? AND h.returned_at IS NULL
            AND (h.released_at IS NOT NULL OR h.requested_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR)`, [id, id, id]);
        if (work.some(({ branchId }) => removed.includes(branchId) || (current.role === 'instructor' && input.role !== 'instructor'))) {
          throw new ConflictException('Resolve the account’s training assignments, upcoming sessions, or active vehicle handovers before changing access.');
        }
      }
      if (input.role !== 'instructor') await db.execute('DELETE FROM instructor_vehicle_classes WHERE staff_id=?',[id]);
      else if (input.classCodes !== undefined || current.role !== 'instructor') await this.saveInstructorClasses(db,id,input.classCodes ?? []);
      const mobile=input.mobile ?? current.mobile;
      await db.execute('UPDATE staff_accounts SET email=?,mobile=?,display_name=?,role=?,instructor_title=? WHERE id=?',
        [input.email,mobile,input.displayName,input.role,instructorTitle,id]);
      if (mobile) await recordOwnerContactEdit(db,'staff',id,'mobile',current.mobile,mobile,actor);
      await recordOwnerContactEdit(db, 'staff', id, 'email', current.email, input.email, actor);
      for (const branch of removed) await db.execute('DELETE FROM staff_branches WHERE staff_id=? AND branch_id=?', [id, branch]);
      for (const branch of added) await db.execute('INSERT INTO staff_branches (staff_id,branch_id) VALUES (?,?)', [id, branch]);
      if (current.role !== input.role || current.email !== input.email || current.mobile !== mobile || removed.length || added.length) {
        await db.execute('DELETE FROM staff_sessions WHERE staff_id=?', [id]);
      }
      await this.audit(db, actor, 'staff.updated', id);
    });
    const [[updated]]=await this.connections.mysql.execute<(RowDataPacket & {mobile:string|null;mustChangePassword:boolean|number})[]>('SELECT mobile,must_change_password AS mustChangePassword FROM staff_accounts WHERE id=?',[id]);
    return { id, ...input, mobile:updated.mobile,mustChangePassword:updated.mustChangePassword, instructorTitle };
  }

  async listStudents({ search, branch, before }: StudentDirectoryQuery) {
    const searchText = search || null;
    type StudentRow = RowDataPacket & { id: string; fullName: string; branchId:string; branchName: string; initialsName: string; email: string; mobile: string; capturedPortrait:number };
    const [rows] = await this.connections.mysql.execute<StudentRow[]>(`
      SELECT CAST(r.id AS CHAR) AS id, r.full_name AS fullName, r.branch_id AS branchId, b.name AS branchName,
        JSON_UNQUOTE(JSON_EXTRACT(r.application, '$.initialsName')) AS initialsName,
        JSON_UNQUOTE(JSON_EXTRACT(r.application, '$.email')) AS email, a.mobile, a.portrait_jpeg IS NOT NULL AS capturedPortrait
      FROM student_accounts a JOIN learner_registrations r ON r.id=a.registration_id JOIN branches b ON b.id=r.branch_id
      WHERE (? IS NULL OR r.branch_id=?) AND (? IS NULL OR r.id<CAST(? AS UNSIGNED))
        AND (? IS NULL OR INSTR(r.full_name,?)>0 OR INSTR(a.mobile,?)>0 OR INSTR(CONCAT('RS-', LPAD(CAST(r.id AS CHAR), GREATEST(6,CHAR_LENGTH(CAST(r.id AS CHAR))), '0')),?)>0)
      ORDER BY r.id DESC LIMIT 51`, [branch ?? null, branch ?? null, before ?? null, before ?? null,
      searchText, searchText, searchText?.replace(/^0/, '94') ?? null, searchText]);
    const items = rows.slice(0, 50).map((row) => ({ ...row, reference: `RS-${row.id.padStart(6, '0')}` }));
    return { items, nextBefore: rows.length > 50 ? items.at(-1)?.id : undefined };
  }

  async updateInstructorTitle(id: string, title: InstructorTitle, actor: string) {
    await this.transaction(async (db) => {
      const [[account]] = await db.execute<(RowDataPacket & { title: InstructorTitle | null })[]>(
        "SELECT instructor_title AS title FROM staff_accounts WHERE id=? AND role='instructor' FOR UPDATE", [id],
      );
      if (!account) throw new NotFoundException('Instructor account not found.');
      if ((account.title ?? 'instructor') === title) return;
      await db.execute('UPDATE staff_accounts SET instructor_title=? WHERE id=?', [title, id]);
      await this.audit(db, actor, 'staff.instructor_title', id);
    });
    return { instructorTitle: title };
  }

  async initializeOwner(input: Omit<StaffInput, 'password'>, passwordHash: string) {
    const db = await this.connections.mysql.getConnection();
    try {
      const [lock] = await db.query<(RowDataPacket & { acquired: number })[]>("SELECT GET_LOCK('ruwansiri-initialize-owner', 10) AS acquired");
      if (lock[0]?.acquired !== 1) throw new Error('Could not acquire owner initialization lock');
      try {
        const [existing] = await db.query<RowDataPacket[]>("SELECT id FROM staff_accounts WHERE role = 'owner' LIMIT 1");
        if (existing.length) throw new Error('An owner account already exists');
        await db.beginTransaction();
        try {
          const id = randomUUID();
          await this.insertAccount(db, id, input, passwordHash);
          await this.audit(db, id, 'owner.initialized', id);
          await db.commit();
        } catch (error) {
          await db.rollback();
          throw error;
        }
      } finally {
        await db.query("SELECT RELEASE_LOCK('ruwansiri-initialize-owner')");
      }
    } finally {
      db.release();
    }
  }

  async passwordCredential(tokenHash:string) {
    const [[account]]=await this.connections.mysql.execute<(RowDataPacket & {id:string;passwordHash:string;pending:number})[]>(`SELECT a.id,a.password_hash AS passwordHash,a.must_change_password AS pending FROM staff_accounts a JOIN staff_sessions s ON s.staff_id=a.id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP()`,[tokenHash]);
    return account;
  }

  async changeFirstPassword(id:string,tokenHash:string,previousHash:string,passwordHash:string) {
    await this.transaction(async db=>{
      const [[account]]=await db.execute<RowDataPacket[]>('SELECT id FROM staff_accounts WHERE id=? AND must_change_password=TRUE AND password_hash=? FOR UPDATE',[id,previousHash]);
      const [[session]]=await db.execute<RowDataPacket[]>('SELECT token_hash FROM staff_sessions WHERE staff_id=? AND token_hash=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE',[id,tokenHash]);
      if (!account || !session) throw new ForbiddenException('Sign in again with your staff account.');
      await db.execute('UPDATE staff_accounts SET password_hash=?,must_change_password=FALSE WHERE id=?',[passwordHash,id]);
      await db.execute('DELETE FROM staff_sessions WHERE staff_id=?',[id]);
      await this.audit(db,id,'staff.temporary_password_changed',id);
    });
  }

  async replaceTemporaryPassword(id:string,passwordHash:string,actor:string) {
    let contact:{email:string;mobile:string}|undefined;
    await this.transaction(async db=>{
      const [accounts] = await db.execute<(RowDataPacket & {id:string;role:StaffRole;email:string;mobile:string|null})[]>(
        'SELECT id,role,email,mobile FROM staff_accounts WHERE id IN (?,?) ORDER BY id FOR UPDATE', [id,actor]);
      if (accounts.find(account=>account.id===actor)?.role!=='owner') throw new ForbiddenException('Owner access is required.');
      const account=accounts.find(account=>account.id===id);
      if (!account) throw new NotFoundException('Staff account not found.');
      if (!account.mobile) throw new ConflictException('Register a staff mobile number before resetting the password.');
      await db.execute('UPDATE staff_accounts SET password_hash=?,must_change_password=TRUE WHERE id=?',[passwordHash,id]);
      await db.execute('DELETE FROM staff_sessions WHERE staff_id=?',[id]);
      await this.audit(db,actor,'staff.temporary_password_replaced',id);
      contact={email:account.email,mobile:account.mobile};
    });
    return contact!;
  }

  async bootstrapMobile(email:string,mobile:string) {
    await this.transaction(async db=>{
      const [[owner]]=await db.execute<RowDataPacket[]>("SELECT id FROM staff_accounts WHERE role='owner' AND email=? FOR UPDATE",[email]);
      if (!owner) throw new NotFoundException('Owner account not found.');
      const [result]=await db.execute<ResultSetHeader>('UPDATE staff_accounts SET mobile=? WHERE id=? AND mobile IS NULL',[mobile,owner.id]);
      if (result.affectedRows!==1) throw new ConflictException('The owner already has a registered mobile number.');
      await recordOwnerContactEdit(db,'staff',owner.id,'mobile',null,mobile,owner.id);
      await db.execute('DELETE FROM staff_sessions WHERE staff_id=?',[owner.id]);
      await this.audit(db,owner.id,'staff.mobile_bootstrap',owner.id);
    });
  }

  private async insertAccount(db: PoolConnection, id: string, input: Omit<StaffInput, 'password'>, passwordHash: string, temporary=false) {
    await db.execute(
      'INSERT INTO staff_accounts (id, email, display_name, role, password_hash, instructor_title, mobile,must_change_password) VALUES (?, ?, ?, ?, ?, ?, ?,?)',
      [id, input.email, input.displayName, input.role, passwordHash, input.instructorTitle ?? null,input.mobile,temporary],
    );
  }

  private async audit(db: PoolConnection, actorId: string, action: string, targetId: string) {
    await db.execute(
      'INSERT INTO staff_audit (actor_id, action, target_id, occurred_at) VALUES (?, ?, ?, UTC_TIMESTAMP())',
      [actorId, action, targetId],
    );
  }

  private async transaction(work: (db: PoolConnection) => Promise<void>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await work(db);
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }
}
