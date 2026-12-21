import { randomBytes, randomUUID } from 'node:crypto';
import { verify } from '@node-rs/argon2';
import { Body, ConflictException, Controller, ForbiddenException, Get, Header, HttpCode, Injectable, NotFoundException, Param, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { digest, hashPassword, limitLogin } from '../auth/credentials';
import { employeeQr } from '../auth/digital-id';
import { config } from '../infrastructure/config';
import { Connections } from '../infrastructure/connections';
import { StaffAuth } from './auth';
import { passwordSchema } from './contracts';
import { parse, sessionCookie, sessionToken, verifyOrigin } from './http';

const kioskCookie = new URL(config.WEB_ORIGIN).protocol === 'https:' ? '__Host-ruwansiri-attendance' : 'ruwansiri-attendance';
const kioskDuration = 12 * 60 * 60;
const credentials = z.object({ username:z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{1,64}$/), password:z.string().min(1).max(128) }).strict();
const kioskUsername = z.string().trim().toLowerCase().regex(/^attendance(?:-[a-z0-9_-]{1,53})?$/);
export const kioskAccountInput = z.object({ username:kioskUsername, branchId:z.uuid(), password:passwordSchema }).strict();
const punch = z.object({ action:z.enum(['in','out']), qr:employeeQr }).strict();
const dates = "DATE_FORMAT(s.checked_in_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS checkedIn, DATE_FORMAT(s.checked_out_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS checkedOut";
type Kiosk = RowDataPacket & { id: string; branchId: string; branchName: string };
type Shift = RowDataPacket & { id: string; branchId: string; checkedIn: string; checkedOut: string | null };

@Injectable()
export class EmployeeAttendance {
  private readonly dummyHash = hashPassword(randomBytes(32).toString('hex'));

  constructor(private readonly connections: Connections) {}

  async login({ username, password }: z.infer<typeof credentials>, ip: string) {
    await limitLogin(this.connections, 'attendance', username, ip);
    const db = this.connections.mysql;
    const [[kiosk]] = await db.execute<(RowDataPacket & { id: string; hash: string })[]>(
      'SELECT id,password_hash AS hash FROM attendance_kiosks WHERE username=?',[username]);
    const correct = await verify(kiosk?.hash ?? await this.dummyHash,password);
    if (!kiosk || !correct) throw new UnauthorizedException('Username or password is incorrect.');
    const token = randomBytes(32).toString('base64url');
    await db.execute('DELETE FROM attendance_kiosk_sessions WHERE expires_at<=UTC_TIMESTAMP() LIMIT 100');
    const [result] = await db.execute<ResultSetHeader>(
      'INSERT INTO attendance_kiosk_sessions SELECT ?,id,TIMESTAMPADD(SECOND,?,UTC_TIMESTAMP()) FROM attendance_kiosks WHERE id=? AND password_hash=?',
      [digest(token),kioskDuration,kiosk.id,kiosk.hash]);
    if (result.affectedRows !== 1) throw new UnauthorizedException('Username or password is incorrect.');
    return token;
  }

  async kiosk(token?: string) {
    if (!token) throw new UnauthorizedException('Sign in to the attendance phone.');
    const [[kiosk]] = await this.connections.mysql.execute<Kiosk[]>(
      `SELECT k.id,k.branch_id AS branchId,b.name AS branchName FROM attendance_kiosk_sessions session
       JOIN attendance_kiosks k ON k.id=session.kiosk_id JOIN branches b ON b.id=k.branch_id
       WHERE session.token_hash=? AND session.expires_at>UTC_TIMESTAMP()`,[digest(token)]);
    if (!kiosk) throw new UnauthorizedException('Sign in to the attendance phone.');
    return kiosk;
  }

  async logout(token?: string) {
    if (token) await this.connections.mysql.execute('DELETE FROM attendance_kiosk_sessions WHERE token_hash=?',[digest(token)]);
  }

  async record(kiosk: Kiosk, { action, qr }: z.infer<typeof punch>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [[employee]] = await db.execute<(RowDataPacket & { id: string; name: string; role: string })[]>(
        'SELECT id,display_name AS name,role FROM staff_accounts WHERE digital_id=? FOR UPDATE',[qr.split(':')[2]]);
      if (!employee || employee.role === 'owner') throw new ForbiddenException('This ID is not eligible for employee attendance.');
      const [[membership]] = await db.execute<RowDataPacket[]>(
        'SELECT staff_id FROM staff_branches WHERE staff_id=? AND branch_id=? LOCK IN SHARE MODE',[employee.id,kiosk.branchId]);
      if (!membership) throw new ForbiddenException('This employee is assigned to a different branch.');
      const [[open]] = await db.execute<Shift[]>(
        `SELECT CAST(s.id AS CHAR) AS id, s.branch_id AS branchId, ${dates} FROM employee_shifts s WHERE s.active_staff=?`,[employee.id]);
      if (open && open.branchId !== kiosk.branchId) throw new ConflictException('This employee is already checked in at another branch.');
      if (action === 'out' && !open) throw new ConflictException('No open shift. Check in before checking out.');
      if (action === 'in' && open) {
        await db.commit();
        return { name:employee.name, action, at:open.checkedIn, duplicate:true };
      }
      if (action === 'in') {
        await db.execute('INSERT INTO employee_shifts (staff_id,branch_id,checked_in_at,check_in_kiosk) VALUES (?,?,UTC_TIMESTAMP(3),?)',
          [employee.id,kiosk.branchId,kiosk.id]);
      } else {
        await db.execute('UPDATE employee_shifts SET checked_out_at=UTC_TIMESTAMP(3),check_out_kiosk=? WHERE id=?',[kiosk.id,open.id]);
      }
      const [[shift]] = await db.execute<Shift[]>(
        `SELECT ${dates} FROM employee_shifts s WHERE s.staff_id=? ORDER BY s.id DESC LIMIT 1`,[employee.id]);
      await db.commit();
      return { name:employee.name, action, at: action === 'in' ? shift.checkedIn : shift.checkedOut, duplicate:false };
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  async createKiosk(actor: string, input: z.infer<typeof kioskAccountInput>) {
    const passwordHash = await hashPassword(input.password);
    const id = randomUUID();
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [[branch]] = await db.execute<RowDataPacket[]>('SELECT name FROM branches WHERE id=? FOR UPDATE',[input.branchId]);
      if (!branch) throw new NotFoundException('Branch not found.');
      await db.execute('INSERT INTO attendance_kiosks(id,username,branch_id,password_hash) VALUES (?,?,?,?)',
        [id,input.username,input.branchId,passwordHash]);
      await db.execute("INSERT INTO staff_audit(actor_id,action,target_id,occurred_at) VALUES (?,'attendance.device_created',?,UTC_TIMESTAMP())",[actor,id]);
      await db.commit();
      return { id,username:input.username,branchName:branch.name };
    } catch (error) {
      await db.rollback();
      if ((error as { code?:string })?.code==='ER_DUP_ENTRY') throw new ConflictException('That attendance username is already in use.');
      throw error;
    } finally { db.release(); }
  }

  async kioskAccounts() {
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(
      'SELECT k.id,k.username,b.name AS branchName FROM attendance_kiosks k JOIN branches b ON b.id=k.branch_id ORDER BY b.name,k.username');
    return rows;
  }

  async revokeKiosk(id: string) {
    await this.connections.mysql.execute('DELETE FROM attendance_kiosk_sessions WHERE kiosk_id=?',[id]);
  }

  async history(employee?: string) {
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(
      `SELECT CAST(s.id AS CHAR) AS id,a.display_name AS name,b.name AS branchName,${dates}
       FROM employee_shifts s JOIN staff_accounts a ON a.id=s.staff_id JOIN branches b ON b.id=s.branch_id
       ${employee ? 'WHERE s.staff_id=?' : ''} ORDER BY s.id DESC LIMIT 100`, employee ? [employee] : []);
    return rows;
  }
}

@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: EmployeeAttendance, private readonly staff: StaffAuth) {}

  @Post('login')
  @Header('Cache-Control','no-store')
  @HttpCode(204)
  async login(@Req() req: IncomingMessage,@Body() body: unknown,@Res({ passthrough:true }) res: ServerResponse) {
    verifyOrigin(req);
    const token = await this.attendance.login(parse(credentials,body),req.socket.remoteAddress ?? 'unknown');
    await this.staff.signOut(sessionToken(req));
    res.setHeader('Set-Cookie',[sessionCookie(token,kioskDuration,kioskCookie),sessionCookie('',0)]);
  }

  @Post('logout')
  @Header('Cache-Control','no-store')
  @HttpCode(204)
  async logout(@Req() req: IncomingMessage,@Res({ passthrough:true }) res: ServerResponse) {
    verifyOrigin(req);
    await this.attendance.logout(sessionToken(req,kioskCookie));
    res.setHeader('Set-Cookie',sessionCookie('',0,kioskCookie));
  }

  @Get('kiosk')
  @Header('Cache-Control','no-store')
  async kiosk(@Req() req: IncomingMessage) {
    const { branchName } = await this.attendance.kiosk(sessionToken(req,kioskCookie));
    return { branchName };
  }

  @Post('punch')
  @Header('Cache-Control','no-store')
  async record(@Req() req: IncomingMessage,@Body() body: unknown) {
    verifyOrigin(req);
    return this.attendance.record(await this.attendance.kiosk(sessionToken(req,kioskCookie)),parse(punch,body));
  }

  @Get('status')
  @Header('Cache-Control','no-store')
  async status(@Req() req: IncomingMessage) {
    const account = await this.staff.sessionIdentity(sessionToken(req));
    return { working: await this.staff.attendanceWorking(account) };
  }

  @Get('devices')
  @Header('Cache-Control','no-store')
  async devices(@Req() req: IncomingMessage) {
    await this.owner(req);
    return this.attendance.kioskAccounts();
  }

  @Post('devices')
  @Header('Cache-Control','no-store')
  async createDevice(@Req() req: IncomingMessage,@Body() body: unknown) {
    verifyOrigin(req);
    const actor = await this.owner(req);
    return this.attendance.createKiosk(actor.id,parse(kioskAccountInput,body));
  }

  @Post('devices/:id/revoke')
  @Header('Cache-Control','no-store')
  @HttpCode(204)
  async revoke(@Req() req: IncomingMessage,@Param('id') id: string) {
    verifyOrigin(req);
    await this.owner(req);
    await this.attendance.revokeKiosk(parse(z.uuid(),id));
  }

  private async owner(req: IncomingMessage) {
    const account = await this.staff.getIdentity(sessionToken(req));
    if (account.role !== 'owner') throw new ForbiddenException('Only owners can manage attendance phones.');
    return account;
  }

  @Get('history')
  @Header('Cache-Control','no-store')
  async history(@Req() req: IncomingMessage) {
    const account = await this.staff.getIdentity(sessionToken(req));
    return this.attendance.history(account.role === 'owner' ? undefined : account.id);
  }
}
