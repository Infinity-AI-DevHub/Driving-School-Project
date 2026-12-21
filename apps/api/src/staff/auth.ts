import type { RowDataPacket } from 'mysql2/promise';
import { randomBytes } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { verify } from '@node-rs/argon2';
import { profilePhotoStatus, profilePortrait, saveProfileCapture } from '../auth/profile-photo';
import { accountDigitalId } from '../auth/digital-id';
import { digest, hashPassword, limitLogin } from '../auth/credentials';
import { Connections } from '../infrastructure/connections';
import { StaffOtp } from './otp';
import { sriLankanMobile } from '../messaging/textlk';
import { StaffRepository, type StaffIdentity } from './repository';

export const staffSessionDuration = 8 * 60 * 60;

@Injectable()
export class StaffAuth {
  private readonly dummyHash = hashPassword(randomBytes(32).toString('hex'));

  constructor(private readonly repository: StaffRepository, private readonly connections: Connections,private readonly otp:StaffOtp) {}

  async signIn(email: string, password: string, ip: string) {
    await limitLogin(this.connections, 'staff', email, ip);

    const account = await this.repository.findCredential(email);
    const valid = await verify(account?.passwordHash ?? await this.dummyHash, password);
    if (!account || !valid) throw new UnauthorizedException('Email or password is incorrect');

    const mobile=account.mobile && sriLankanMobile(account.mobile);
    if (!mobile) throw new ForbiddenException('A registered staff mobile number is required. Contact the owner.');
    return this.otp.issue({id:account.id,email:account.email,mobile,passwordFingerprint:digest(account.passwordHash)});
  }

  async resendSignIn(challenge:string,ip:string) {
    const {snapshot,until}=await this.otp.resendProof(challenge,ip);
    const account=await this.repository.findCredential(snapshot.email);
    if (!account || account.id!==snapshot.id || digest(account.passwordHash)!==snapshot.passwordFingerprint || account.mobile!==snapshot.mobile) {
      throw new UnauthorizedException('Sign-in details changed. Start again.');
    }
    return this.otp.issue(snapshot,{token:challenge,until});
  }

  async verifySignIn(challenge:string,code:string,ip:string) {
    const snapshot=await this.otp.consume(challenge,code,ip);
    const account=await this.repository.findCredential(snapshot.email);
    if (!account || account.id!==snapshot.id || digest(account.passwordHash)!==snapshot.passwordFingerprint || account.mobile!==snapshot.mobile) {
      throw new UnauthorizedException('Sign-in details changed. Start again.');
    }
    const token=randomBytes(32).toString('base64url');
    if (!await this.repository.startSession(account.id,digest(token),staffSessionDuration,account.email,account.passwordHash,snapshot.mobile)) {
      throw new UnauthorizedException('Sign-in details changed. Start again.');
    }
    return token;
  }

  async sessionIdentity(token: string | undefined, stage:'workspace'|'photo'|'password'='workspace') {
    const account = token ? await this.repository.findSession(digest(token)) : null;
    if (!account) throw new UnauthorizedException('Sign in with your staff account');
    if (account.mustChangePassword && stage!=='password') throw new ForbiddenException('Change your temporary password before using the staff portal.');
    if (stage==='workspace' && !account.capturedPortrait) throw new ForbiddenException('Set up your digital ID photo before using the staff portal.');
    if (account.role === 'front_desk' && account.branchIds.length !== 1) {
      throw new ForbiddenException('Ask the owner to assign exactly one branch to this front-desk account.');
    }
    return account;
  }

  async passwordStatus(token?:string) {
    return {mustChangePassword:Boolean((await this.sessionIdentity(token,'password')).mustChangePassword)};
  }

  async changeFirstPassword(token:string|undefined,password:string) {
    if (!token) throw new UnauthorizedException('Sign in with your staff account');
    const account=await this.repository.passwordCredential(digest(token));
    if (!account) throw new UnauthorizedException('Sign in with your staff account');
    if (!account.pending) throw new ForbiddenException('First-time password change is not required.');
    if (await verify(account.passwordHash,password)) throw new BadRequestException('Choose a different password from your temporary password.');
    await this.repository.changeFirstPassword(account.id,digest(token),account.passwordHash,await hashPassword(password));
  }

  async attendanceWorking(account: StaffIdentity) {
    if (account.role === 'owner') return true;
    const [[shift]] = await this.connections.mysql.execute<RowDataPacket[]>(
      'SELECT branch_id AS branchId FROM employee_shifts WHERE active_staff=?',[account.id]);
    return Boolean(shift && account.branchIds.includes(shift.branchId));
  }

  async getIdentity(token: string | undefined) {
    return this.sessionIdentity(token);
  }

  async digitalId(token: string | undefined) {
    return this.identityCard(await this.sessionIdentity(token));
  }

  async digitalIdForAccount(id: string) {
    const [[account]] = await this.connections.mysql.execute<(RowDataPacket & StaffIdentity)[]>(
      'SELECT id,display_name AS displayName,role,instructor_title AS instructorTitle FROM staff_accounts WHERE id=?', [id]);
    if (!account) throw new NotFoundException('Employee ID not found.');
    return this.identityCard(account);
  }

  private async identityCard(account: Pick<StaffIdentity, 'id' | 'displayName' | 'role' | 'instructorTitle'>) {
    const qr = await accountDigitalId(this.connections.mysql, 'employee', account.id);
    if (!qr) throw new NotFoundException('Employee ID not found.');
    const [portrait, categories] = await Promise.all([
      profilePortrait(this.connections.mysql, 'staff', account.id),
      account.role === 'instructor' ? this.assignedVehicleCategories(account.id) : undefined,
    ]);
    return { qr, name: account.displayName, role: account.role, instructorTitle: account.instructorTitle, portrait, categories };
  }

  private async assignedVehicleCategories(id: string) {
    const [rows] = await this.connections.mysql.execute<(RowDataPacket & { code: string })[]>(`
      SELECT DISTINCT ta.class_code AS code
      FROM training_assignments ta
      JOIN learner_registrations r ON r.id=ta.registration_id
      JOIN staff_branches sb ON sb.staff_id=ta.instructor_id AND sb.branch_id=r.branch_id
      WHERE ta.instructor_id=?
      ORDER BY code`, [id]);
    return rows.map(({ code }) => code);
  }

  async photoStatus(token?: string) {
    const { id } = await this.sessionIdentity(token,'photo');
    return profilePhotoStatus(this.connections.mysql, 'staff', id);
  }

  async savePhoto(token: string | undefined, jpeg: string) {
    const { id } = await this.sessionIdentity(token,'photo');
    await saveProfileCapture(this.connections.mysql, 'staff', id, jpeg);
  }

  async signOut(token: string | undefined) {
    if (token) await this.repository.revokeSession(digest(token));
  }
}
