import { randomBytes, randomInt } from 'node:crypto';
import { Body, Controller, Header, HttpCode, Injectable, Logger, Module, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { MessagingModule } from '../messaging/messaging.module';
import { StaffOtpDelivery } from '../messaging/staff-otp-delivery';
import { registrationIdSchema } from '../registration/contracts';
import { sriLankanMobile } from '../messaging/textlk';
import { emailSchema, passwordSchema, staffOtpSchema } from '../staff/contracts';
import { parse, verifyOrigin } from '../staff/http';
import { digest, hashPassword, limitLogin } from './credentials';

const lifetime = 300;
const retryAfter = 60;
const prefix = 'ruwansiri:password-recovery:';
const studentEmail = "NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.email')),'null')";
const studentNic = "NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.nic')),'null')";
const recoveryRequest = z.discriminatedUnion('audience',[
  z.object({audience:z.literal('staff'),email:emailSchema}).strict(),
  z.object({audience:z.literal('student'),email:emailSchema,mobile:z.string().trim().min(1).max(28),
    nic:z.string().trim().toUpperCase().min(1).max(32),
    reference:z.string().trim().transform(value=>value.match(/^(?:RS-)?0*([1-9]\d{0,19})$/i)?.[1] ?? '').pipe(registrationIdSchema),
  }).strict(),
]);
type Audience = z.infer<typeof recoveryRequest>['audience'];
type Account = RowDataPacket & { id:string; email:string|null; mobile:string|null; nic?:string|null; passwordHash:string };
type Snapshot = { audience:Audience; identifier:string; id:string; email:string; mobile:string; passwordFingerprint:string; nicFingerprint?:string };
const codeDigest = (challenge:string, code:string) => digest(`${challenge}:${code}`);
const invalidCode = () => new UnauthorizedException('Incorrect or expired reset code. Request a new code if needed.');

@Injectable()
export class PasswordRecovery {
  private readonly logger = new Logger(PasswordRecovery.name);
  constructor(private readonly connections:Connections, private readonly delivery:StaffOtpDelivery) {}

  private get redis() {
    return this.connections.publisher.withCommandOptions({abortSignal:AbortSignal.timeout(2000)});
  }

  private async account(audience:Audience, identifier:string) {
    const [[account]] = await this.connections.mysql.execute<Account[]>(audience === 'staff'
      ? 'SELECT id,email,mobile,password_hash AS passwordHash FROM staff_accounts WHERE email=?'
      : `SELECT CAST(a.registration_id AS CHAR) AS id,${studentEmail} AS email,${studentNic} AS nic,a.mobile,a.password_hash AS passwordHash
         FROM student_accounts a JOIN learner_registrations r ON r.id=a.registration_id WHERE a.registration_id=?`, [identifier]);
    return account;
  }

  async request(input:z.infer<typeof recoveryRequest>, ip:string) {
    const { audience } = input;
    const identifier = input.audience === 'staff' ? input.email : input.reference;
    const challenge = randomBytes(32).toString('base64url');
    const response = {challenge, expiresIn:lifetime, resendAfter:retryAfter};
    await limitLogin(this.connections, audience, identifier, ip, 'recovery-request');
    const account = await this.account(audience,identifier);
    const email = emailSchema.safeParse(account?.email);
    const mobile = account?.mobile && sriLankanMobile(account.mobile);
    if (!account?.email || !account.mobile || !email.success || !mobile || !this.delivery.enabled) return response;
    if (input.audience === 'student' && (
      mobile !== sriLankanMobile(input.mobile) || email.data !== input.email || account.nic?.trim().toUpperCase() !== input.nic
    )) return response;
    const scope = prefix + audience + ':' + digest(identifier);
    const allowed = await this.redis.eval(`
      if redis.call('EXISTS',KEYS[1])==1 then return 0 end
      local count=redis.call('INCR',KEYS[2])
      if count==1 then redis.call('EXPIRE',KEYS[2],900) end
      if count>3 then return 0 end
      redis.call('SET',KEYS[1],ARGV[1],'EX',60)
      return 1`, {keys:[scope+':cooldown',scope+':rate'],arguments:[challenge]});
    if (allowed !== 1) return response;

    const code = String(randomInt(1_000_000)).padStart(6,'0');
    const snapshot:Snapshot = {audience,identifier,id:account.id,email:account.email,mobile:account.mobile,
      passwordFingerprint:digest(account.passwordHash), ...(account.nic && {nicFingerprint:digest(account.nic)})};
    const key = prefix + 'challenge:' + digest(challenge);
    const saved = await this.redis.eval(`
      if redis.call('GET',KEYS[3])~=ARGV[4] then return 0 end
      local previous=redis.call('GET',KEYS[2])
      if previous then redis.call('DEL',previous) end
      redis.call('HSET',KEYS[1],'code',ARGV[1],'snapshot',ARGV[2],'attempts','0','active',KEYS[2])
      redis.call('EXPIRE',KEYS[1],ARGV[3])
      redis.call('SET',KEYS[2],KEYS[1],'EX',ARGV[3])
      return 1`, {keys:[key,scope+':active',scope+':cooldown'],
      arguments:[codeDigest(challenge,code),JSON.stringify(snapshot),String(lifetime),challenge]});
    if (saved === 1) void this.deliver(key,email.data,mobile,code);
    return response;
  }

  private async deliver(key:string,email:string,mobile:string,code:string) {
    try {
      await this.delivery.send(email,mobile,code,'reset');
      await this.redis.eval(`
        if redis.call('EXISTS',KEYS[1])==1 then redis.call('HSET',KEYS[1],'delivered','1') end
      `,{keys:[key]});
    } catch {
      this.logger.warn('Password recovery delivery did not complete.');
    }
  }

  async complete(challenge:string,code:string,password:string,ip:string) {
    await limitLogin(this.connections,'staff',challenge,ip,'recovery-verify');
    const result = await this.redis.eval(`
      local active=redis.call('HGET',KEYS[1],'active')
      if not active or redis.call('GET',active)~=KEYS[1] or redis.call('HGET',KEYS[1],'delivered')~='1' then return false end
      if redis.call('HGET',KEYS[1],'code')~=ARGV[1] then
        if redis.call('HINCRBY',KEYS[1],'attempts',1)>=5 then redis.call('DEL',KEYS[1],active) end
        return false
      end
      local snapshot=redis.call('HGET',KEYS[1],'snapshot')
      redis.call('DEL',KEYS[1],active)
      return snapshot`, {keys:[prefix+'challenge:'+digest(challenge)],arguments:[codeDigest(challenge,code)]});
    if (typeof result !== 'string') throw invalidCode();
    const proof = JSON.parse(result) as Snapshot;
    const account = await this.account(proof.audience,proof.identifier);
    if (!account || account.id!==proof.id || account.email!==proof.email || account.mobile!==proof.mobile ||
        digest(account.passwordHash)!==proof.passwordFingerprint ||
        (proof.audience==='student' && (!account.nic || digest(account.nic)!==proof.nicFingerprint))) throw invalidCode();

    const passwordHash = await hashPassword(password);
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const staff = proof.audience === 'staff';
      const [updated] = await db.execute<ResultSetHeader>(staff
        ? 'UPDATE staff_accounts SET password_hash=?,must_change_password=FALSE WHERE id=? AND BINARY email=? AND mobile=? AND BINARY password_hash=?'
        : `UPDATE student_accounts a JOIN learner_registrations r ON r.id=a.registration_id
           SET a.password_hash=?,a.must_change_password=FALSE
           WHERE a.registration_id=? AND BINARY ${studentEmail}=? AND a.mobile=? AND BINARY a.password_hash=? AND BINARY ${studentNic}=?`,
        [passwordHash,proof.id,proof.email,proof.mobile,account.passwordHash,...(staff ? [] : [account.nic ?? null])]);
      if (updated.affectedRows !== 1) throw invalidCode();
      await db.execute(staff ? 'DELETE FROM staff_sessions WHERE staff_id=?' :
        'DELETE FROM student_sessions WHERE registration_id=?',[proof.id]);
      await db.execute('INSERT INTO account_password_recoveries (audience,account_id,occurred_at) VALUES (?,?,UTC_TIMESTAMP())',
        [proof.audience,proof.id]);
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    } finally { db.release(); }
  }
}

@Controller('password-recovery')
class PasswordRecoveryController {
  constructor(private readonly recovery:PasswordRecovery) {}

  @Post('request')
  @HttpCode(200)
  @Header('Cache-Control','no-store')
  request(@Req() request:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(request);
    const input = parse(recoveryRequest,body);
    return this.recovery.request(input,request.socket.remoteAddress ?? 'unknown');
  }

  @Post('complete')
  @HttpCode(204)
  @Header('Cache-Control','no-store')
  complete(@Req() request:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(request);
    const {challenge,code,password} = parse(staffOtpSchema.extend({password:passwordSchema}),body);
    return this.recovery.complete(challenge,code,password,request.socket.remoteAddress ?? 'unknown');
  }
}

@Module({imports:[MessagingModule],controllers:[PasswordRecoveryController],providers:[PasswordRecovery,StaffOtpDelivery]})
export class PasswordRecoveryModule {}
