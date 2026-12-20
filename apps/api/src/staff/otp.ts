import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { HttpException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { digest, limitLogin } from '../auth/credentials';
import { Connections } from '../infrastructure/connections';
import { StaffOtpDelivery } from '../messaging/staff-otp-delivery';

const lifetime=300;
const challengePrefix='ruwansiri:staff-otp:challenge:';
const activePrefix='ruwansiri:staff-otp:active:';
type ContactSnapshot={id:string;email:string;mobile:string;passwordFingerprint:string};
const codeHash=(token:string,code:string)=>createHmac('sha256',token).update(code).digest('hex');

@Injectable()
export class StaffOtp {
  constructor(private readonly connections:Connections,private readonly delivery:StaffOtpDelivery) {}

  async issue(account:ContactSnapshot) {
    const token=randomBytes(32).toString('base64url');
    const key=challengePrefix+digest(token);
    const active=activePrefix+account.id;
    const rate=`ruwansiri:staff-otp:rate:${account.id}`;
    const cooldown=`ruwansiri:staff-otp:cooldown:${account.id}`;
    let allowed:unknown;
    try {
      allowed=await this.connections.publisher.withCommandOptions({abortSignal:AbortSignal.timeout(2000)}).eval(`
        if redis.call('EXISTS',KEYS[2])==1 then return 0 end
        local count=redis.call('INCR',KEYS[1])
        if count==1 then redis.call('EXPIRE',KEYS[1],600) end
        if count>3 then return 0 end
        redis.call('SET',KEYS[2],'1','EX',60)
        local previous=redis.call('GET',KEYS[3])
        if previous then redis.call('DEL',previous) end
        redis.call('SET',KEYS[3],KEYS[4],'EX',300)
        return 1`,{keys:[rate,cooldown,active,key]});
    } catch { throw new ServiceUnavailableException('Staff verification is temporarily unavailable.'); }
    if (allowed!==1) throw new HttpException('Wait before requesting another sign-in code.',429);
    const code=String(randomInt(0,1_000_000)).padStart(6,'0');
    await this.delivery.send(account.email,account.mobile,code);
    try {
      const saved=await this.connections.publisher.withCommandOptions({abortSignal:AbortSignal.timeout(2000)}).eval(`
        if redis.call('GET',KEYS[2])~=KEYS[1] then return 0 end
        redis.call('HSET',KEYS[1],'hash',ARGV[1],'snapshot',ARGV[2],'attempts','0','active',KEYS[2])
        redis.call('EXPIRE',KEYS[1],ARGV[3])
        redis.call('SET',KEYS[2],KEYS[1],'EX',ARGV[3])
        return 1`,{keys:[key,active],arguments:[codeHash(token,code),JSON.stringify(account),String(lifetime)]});
      if(saved!==1) throw new Error('Challenge superseded');
    } catch { throw new ServiceUnavailableException('Staff verification is temporarily unavailable.'); }
    return {challenge:token,expiresIn:lifetime};
  }

  async consume(token:string,code:string,ip:string):Promise<ContactSnapshot> {
    await limitLogin(this.connections,'staff',digest(token),ip,'otp-verify');
    let result:unknown;
    try {
      result=await this.connections.publisher.withCommandOptions({abortSignal:AbortSignal.timeout(2000)}).eval(`
        local active=redis.call('HGET',KEYS[1],'active')
        if not active or redis.call('GET',active)~=KEYS[1] then return false end
        if redis.call('HGET',KEYS[1],'hash')~=ARGV[1] then
          local attempts=redis.call('HINCRBY',KEYS[1],'attempts',1)
          if attempts>=5 then redis.call('DEL',KEYS[1],active) end
          return false
        end
        local snapshot=redis.call('HGET',KEYS[1],'snapshot')
        redis.call('DEL',KEYS[1],active)
        return snapshot`,{keys:[challengePrefix+digest(token)],arguments:[codeHash(token,code)]});
    } catch { throw new ServiceUnavailableException('Staff verification is temporarily unavailable.'); }
    if (typeof result!=='string') throw new UnauthorizedException('Incorrect or expired sign-in code. Try again or request a new code.');
    return JSON.parse(result) as ContactSnapshot;
  }
}
