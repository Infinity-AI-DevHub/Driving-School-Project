import { StudentReport } from '../registration/student-report';
import { streamLearningMedia } from '../learning/catalog';
import { randomBytes } from 'node:crypto';
import {
  BadRequestException, Body, Controller, ForbiddenException, Get, Header, HttpCode, Inject, Injectable, Module, NotFoundException, Param, Post, Query, Req, Res, UnauthorizedException,
} from '@nestjs/common';
import { verify } from '@node-rs/argon2';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { studentLoginIdentifier } from '../auth/demo-logins';
import { captureSchema, profilePhotoStatus, profilePortrait, requireProfilePhoto, saveProfileCapture } from '../auth/profile-photo';
import { accountDigitalId } from '../auth/digital-id';
import { digest, hashPassword, limitLogin } from '../auth/credentials';
import { GpsModule } from '../gps/gps.module';
import { FleetGps } from '../gps/gps.service';
import { Connections } from '../infrastructure/connections';
import { answerSchema, bookingSchema as requestSchema, LearningModule, LearningService, lectureSchema, numberSchema } from '../learning/learning';
import { DmtRepository } from '../registration/dmt-repository';
import { issuedCard } from '../registration/issued-card';
import { RegistrationModule } from '../registration/registration.module';
import { RegistrationRepository } from '../registration/repository';
import { sriLankanMobile } from '../messaging/textlk';
import { passwordSchema } from '../staff/contracts';
import { parse, sessionCookie, sessionToken, studentCookieName, verifyOrigin } from '../staff/http';

import { bookingSchema, moveBookingSchema } from '../training/contracts';
import { TrainingModule } from '../training/training.module';
import { TrainingService } from '../training/training.service';

const duration = 8 * 60 * 60;
const credentials = z.object({ mobile: z.string().min(1).max(28), password: z.string().min(1).max(128) }).strict();

type AccountRow = RowDataPacket & { registrationId: string; passwordHash: string };
type StudentRow = RowDataPacket & { id: string; branchId: string; name: string; branch: string; vehicleClasses: string; registeredOn: string; cardIssued: number; mustChangePassword: number; capturedPortrait: number };

@Injectable()
export class StudentAuth {
  private readonly dummyHash = hashPassword(randomBytes(32).toString('hex'));

  constructor(
    @Inject(Connections) private readonly connections: Connections,
    @Inject(RegistrationRepository) private readonly registrations: RegistrationRepository,
    @Inject(DmtRepository) private readonly dmt: DmtRepository,
    @Inject(LearningService) private readonly learning: LearningService,
  ) {}

  async signIn(mobile: string, password: string, ip: string) {
    const normalized = sriLankanMobile(mobile);
    await limitLogin(this.connections, 'student', normalized ?? mobile, ip);
    const [rows] = await this.connections.mysql.execute<AccountRow[]>(
      'SELECT CAST(registration_id AS CHAR) AS registrationId, password_hash AS passwordHash FROM student_accounts WHERE mobile = ?',
      [normalized],
    );
    const account = rows[0];
    const valid = await verify(account?.passwordHash ?? await this.dummyHash, password);
    if (!valid || !account) throw new UnauthorizedException('Mobile number or password is incorrect');
    const token = randomBytes(32).toString('base64url');
    await this.connections.mysql.execute('DELETE FROM student_sessions WHERE expires_at <= UTC_TIMESTAMP() LIMIT 100');
    const [session] = await this.connections.mysql.execute<ResultSetHeader>(
      `INSERT INTO student_sessions (token_hash, registration_id, expires_at)
       SELECT ?, registration_id, TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP())
       FROM student_accounts WHERE registration_id=? AND mobile=? AND password_hash=?`,
      [digest(token), duration, account.registrationId, normalized, account.passwordHash],
    );
    if (session.affectedRows !== 1) throw new UnauthorizedException('Mobile number or password is incorrect');
    return token;
  }

  private async sessionAccount(token?: string) {
    if (!token) throw new UnauthorizedException('Sign in with your student account');
    const [[account]] = await this.connections.mysql.execute<(AccountRow & { mustChangePassword:number })[]>(
      `SELECT CAST(a.registration_id AS CHAR) AS registrationId, a.password_hash AS passwordHash,
        a.must_change_password AS mustChangePassword FROM student_sessions s
       JOIN student_accounts a ON a.registration_id=s.registration_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP()`,[digest(token)]);
    if (!account) throw new UnauthorizedException('Sign in with your student account');
    return account;
  }

  async passwordStatus(token?: string) {
    return { mustChangePassword:Boolean((await this.sessionAccount(token)).mustChangePassword) };
  }

  async changeFirstPassword(token: string | undefined, password: string) {
    const account = await this.sessionAccount(token);
    if (!account.mustChangePassword) throw new ForbiddenException('First-time password change is not required.');
    if (await verify(account.passwordHash,password)) throw new BadRequestException('Choose a different password from your temporary password.');
    const passwordHash = await hashPassword(password);
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [result] = await db.execute<ResultSetHeader>(
        `UPDATE student_accounts SET password_hash=?,must_change_password=FALSE
         WHERE registration_id=? AND must_change_password=TRUE AND password_hash=?`,[passwordHash,account.registrationId,account.passwordHash]);
      if (result.affectedRows !== 1) throw new UnauthorizedException('Sign in again with your student account.');
      await db.execute('DELETE FROM student_sessions WHERE registration_id=?',[account.registrationId]);
      await db.commit();
    } catch (error) { await db.rollback(); throw error; }
    finally { db.release(); }
  }

  async registration(token?: string) {
    if (!token) throw new UnauthorizedException('Sign in with your student account');
    const [rows] = await this.connections.mysql.execute<StudentRow[]>(
      `SELECT CAST(r.id AS CHAR) AS id, r.branch_id AS branchId, COALESCE(a.display_name,r.full_name) AS name, b.name AS branch, r.vehicle_classes AS vehicleClasses,
       DATE_FORMAT(r.registered_on, '%Y-%m-%d') AS registeredOn, r.card_issued_at IS NOT NULL AS cardIssued, a.must_change_password AS mustChangePassword, a.portrait_jpeg IS NOT NULL AS capturedPortrait
       FROM student_sessions s JOIN learner_registrations r ON r.id = s.registration_id JOIN student_accounts a ON a.registration_id=r.id JOIN branches b ON b.id = r.branch_id
       WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()`, [digest(token)],
    );
    const row = rows[0];
    if (!row) throw new UnauthorizedException('Sign in with your student account');
    if (row.mustChangePassword) throw new ForbiddenException('Change your temporary password before using the student portal.');
    const { capturedPortrait, ...registration } = row;
    requireProfilePhoto(capturedPortrait);
    return registration;
  }

  async profile(token?: string) {
    const { id, branchId, mustChangePassword, ...record } = await this.registration(token);
    const [{ details }, learning, [[financial]]] = await Promise.all([
      this.dmt.get(branchId, id), this.learning.access(id),
      this.connections.mysql.execute<(RowDataPacket & {fee:string|null;paid:number|string;licenceIssuedOn:string|null})[]>(`
        SELECT NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.pricing.total')),'null') AS fee,
          COALESCE((SELECT SUM(p.amount_cents) FROM learner_payments p WHERE p.registration_id=r.id),0) AS paid,
          DATE_FORMAT(c.licence_issued_on,'%Y-%m-%d') AS licenceIssuedOn
        FROM learner_registrations r LEFT JOIN learner_dmt_cases c ON c.registration_id=r.id WHERE r.id=? AND r.branch_id=?`,[id,branchId]),
    ]);
    const total = financial.fee === null ? null : Math.round(Number(financial.fee)*100);
    const paid = Number(financial.paid);
    return {
      ...record, mustChangePassword: Boolean(mustChangePassword), reference: `RS-${id.padStart(6, '0')}`, cardIssued: Boolean(record.cardIssued),
      learning, payments: {total,paid,balance:total===null ? null : total-paid}, licenceIssuedOn:financial.licenceIssuedOn,
      exams: { written: details.written, practical: details.practical, retestOn: details.retestOn },
    };
  }

  async digitalId(token?: string) {
    const { id } = await this.registration(token);
    return this.digitalIdForAccount(id);
  }

  async digitalIdForAccount(id: string) {
    const [[record]] = await this.connections.mysql.execute<(RowDataPacket & Pick<StudentRow, 'name' | 'branch' | 'vehicleClasses'>)[]>(
      `SELECT r.full_name AS name,b.name AS branch,r.vehicle_classes AS vehicleClasses
       FROM student_accounts a JOIN learner_registrations r ON r.id=a.registration_id
       JOIN branches b ON b.id=r.branch_id WHERE a.registration_id=?`, [id]);
    if (!record) throw new NotFoundException('Student ID not found.');
    const qr = await accountDigitalId(this.connections.mysql, 'student', id);
    if (!qr) throw new NotFoundException('Student ID not found.');
    const categories = [...new Set(record.vehicleClasses.split(/[+,;]/).map((category) => category.trim()).filter(Boolean))];
    return { qr, name: record.name, branch: record.branch, categories,
      portrait: await profilePortrait(this.connections.mysql, 'student', id), reference: `RS-${id.padStart(6, '0')}` };
  }

  private async photoAccount(token?: string) {
    const account = await this.sessionAccount(token);
    if (account.mustChangePassword) throw new ForbiddenException('Change your temporary password before using the student portal.');
    return account.registrationId;
  }

  async photoStatus(token?: string) {
    return profilePhotoStatus(this.connections.mysql, 'student', await this.photoAccount(token));
  }

  async savePhoto(token: string | undefined, jpeg: string) {
    await saveProfileCapture(this.connections.mysql, 'student', await this.photoAccount(token), jpeg);
  }

  async card(token?: string) {
    const { id, branchId } = await this.registration(token);
    return issuedCard(this.registrations, this.dmt, branchId, id);
  }

  async signOut(token?: string) {
    if (token) await this.connections.mysql.execute('DELETE FROM student_sessions WHERE token_hash = ?', [digest(token)]);
  }
}

@Controller('student')
class StudentController {
  constructor(
    @Inject(StudentAuth) private readonly auth: StudentAuth,
    @Inject(LearningService) private readonly learning: LearningService,
    @Inject(TrainingService) private readonly training: TrainingService,
    @Inject(FleetGps) private readonly gps: FleetGps,
    @Inject(StudentReport) private readonly reports:StudentReport,
  ) {}

  @Post('login')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async login(@Req() request: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse, @Body() body: unknown) {
    verifyOrigin(request);
    const { mobile, password } = parse(credentials, body);
    const token = await this.auth.signIn(studentLoginIdentifier(mobile), password, request.socket.remoteAddress ?? 'unknown');
    response.setHeader('Set-Cookie', sessionCookie(token, duration, studentCookieName));
  }

  @Get('password-status')
  @Header('Cache-Control', 'no-store')
  passwordStatus(@Req() request: IncomingMessage) {
    return this.auth.passwordStatus(sessionToken(request,studentCookieName));
  }

  @Post('first-password')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async changeFirstPassword(@Req() request: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse, @Body() body: unknown) {
    verifyOrigin(request);
    const { password } = parse(z.object({ password:passwordSchema }).strict(),body);
    await this.auth.changeFirstPassword(sessionToken(request,studentCookieName),password);
    response.setHeader('Set-Cookie',sessionCookie('',0,studentCookieName));
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  profile(@Req() request: IncomingMessage) {
    return this.auth.profile(sessionToken(request, studentCookieName));
  }

  @Get('profile-photo')
  @Header('Cache-Control', 'no-store')
  photoStatus(@Req() request: IncomingMessage) {
    return this.auth.photoStatus(sessionToken(request, studentCookieName));
  }

  @Post('profile-photo')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  async savePhoto(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    await this.auth.savePhoto(sessionToken(request, studentCookieName), parse(captureSchema, body).jpeg);
  }

  @Get('digital-id')
  @Header('Cache-Control', 'no-store')
  digitalId(@Req() request: IncomingMessage) {
    return this.auth.digitalId(sessionToken(request, studentCookieName));
  }

  @Get('card')
  @Header('Cache-Control', 'no-store')
  card(@Req() request: IncomingMessage) {
    return this.auth.card(sessionToken(request, studentCookieName));
  }

  @Get('report.pdf')
  @Header('Cache-Control','private, no-store')
  async report(@Req() request:IncomingMessage) {
    return this.reports.download(await this.registrationId(request));
  }

  @Get('learning')
  @Header('Cache-Control', 'no-store')
  async materials(@Req() request: IncomingMessage) {
    return this.learning.overview(await this.registrationId(request));
  }

  @Get('learning/practical')
  @Header('Cache-Control','no-store')
  async practicalMaterials(@Req() request: IncomingMessage) {
    return this.learning.practical(await this.registrationId(request));
  }

  @Get('learning/media/:id')
  async learningMedia(@Req() request: IncomingMessage, @Param('id') id:string, @Res() response:ServerResponse) {
    const asset = await this.learning.attachment(await this.registrationId(request),parse(z.uuid(),id));
    streamLearningMedia(request,response,asset);
  }

  @Post('learning/read')
  async markReading(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    const { id, read } = parse(lectureSchema, body);
    return this.learning.recordReading(await this.registrationId(request), id, read);
  }

  @Post('learning/papers')
  async startPaper(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    const { paper } = parse(z.object({ paper: numberSchema }).strict(), body);
    return this.learning.start(await this.registrationId(request), paper);
  }

  @Get('learning/attempts/:attempt')
  @Header('Cache-Control', 'no-store')
  async openAttempt(@Req() request: IncomingMessage, @Param('attempt') attempt: string) {
    return this.learning.attempt(await this.registrationId(request), parse(z.uuid(), attempt));
  }

  @Post('learning/attempts/:attempt/answer')
  async answer(@Req() request: IncomingMessage, @Param('attempt') attempt: string, @Body() body: unknown) {
    verifyOrigin(request);
    return this.learning.attempt(await this.registrationId(request), parse(z.uuid(), attempt), parse(answerSchema, body));
  }

  @Post('learning/attempts/:attempt/submit')
  async submit(@Req() request: IncomingMessage, @Param('attempt') attempt: string) {
    verifyOrigin(request);
    return this.learning.attempt(await this.registrationId(request), parse(z.uuid(), attempt), 'submit');
  }

  @Get('lesson-requests')
  @Header('Cache-Control', 'no-store')
  async lessonRequests(@Req() request: IncomingMessage) {
    const id = await this.registrationId(request);
    if ((await this.learning.access(id)).mode !== 'passed') throw new ForbiddenException('The school must confirm a DMT written pass first.');
    return this.learning.lessonRequests(id);
  }

  @Post('lesson-requests')
  async requestLesson(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    return this.learning.requestLesson(await this.registrationId(request), parse(requestSchema, body).date);
  }

  @Get('training')
  @Header('Cache-Control', 'no-store')
  async practical(@Req() request: IncomingMessage) {
    return this.training.student(await this.registrationId(request));
  }

  @Get('training/bookings/:id/gps')
  @Header('Cache-Control', 'no-store')
  async lessonGps(@Req() request: IncomingMessage, @Param('id') id: string, @Query('period') period: unknown, @Query('topic') topic: unknown) {
    return this.gps.lessonReport(parse(z.uuid(),id), { student: await this.registrationId(request) },parse(z.uuid().optional(),period),parse(z.string().trim().min(1).max(255).optional(),topic));
  }

  @Get('training/dashboard-guide')
  @Header('Cache-Control', 'no-store')
  async practicalDashboardGuide(@Req() request: IncomingMessage) {
    return { guide:await this.learning.dashboardGuide(await this.registrationId(request)) };
  }

  @Post('training/bookings')
  async book(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    return this.training.book(await this.registrationId(request), parse(bookingSchema, body));
  }

  @Post('training/bookings/:id/reschedule')
  @HttpCode(204)
  async reschedule(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    await this.training.moveBooking(await this.registrationId(request), parse(z.uuid(), id), parse(moveBookingSchema, body).slot);
  }

  private async registrationId(request: IncomingMessage) {
    return (await this.auth.registration(sessionToken(request, studentCookieName))).id;
  }

  @Post('logout')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async logout(@Req() request: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    verifyOrigin(request);
    await this.auth.signOut(sessionToken(request, studentCookieName));
    response.setHeader('Set-Cookie', sessionCookie('', 0, studentCookieName));
  }
}

@Module({ imports: [RegistrationModule, LearningModule, TrainingModule, GpsModule], controllers: [StudentController], providers: [StudentAuth], exports: [StudentAuth] })
export class StudentModule {}
