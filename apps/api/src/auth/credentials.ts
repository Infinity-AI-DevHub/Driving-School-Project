import { createHash } from 'node:crypto';
import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { hash, Algorithm } from '@node-rs/argon2';
import type { Connections } from '../infrastructure/connections';

export function hashPassword(password: string) {
  return hash(password, { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export async function limitLogin(connections: Connections, audience: 'staff' | 'student' | 'attendance', identifier: string, ip: string, purpose: 'login' | 'password-change' | 'otp-verify' | 'otp-resend' | 'recovery-request' | 'recovery-verify' = 'login') {
  const key = `ruwansiri:${audience}-${purpose}:${digest(ip)}`;
  const accountKey = `ruwansiri:${audience}-${purpose}-account:${digest(identifier)}`;
  let allowed: boolean;
  try {
    const count = await connections.publisher.withCommandOptions({ abortSignal: AbortSignal.timeout(2000) }).eval(
      `local count = redis.call('INCR', KEYS[1])
       if count == 1 then redis.call('EXPIRE', KEYS[1], 60) end
       local account = redis.call('INCR', KEYS[2])
       if account == 1 then redis.call('EXPIRE', KEYS[2], 60) end
       if count <= 20 and account <= 8 then return 1 else return 0 end`,
      { keys: [key, accountKey] },
    );
    allowed = count === 1;
  } catch {
    throw new ServiceUnavailableException('Sign-in is temporarily unavailable');
  }
  if (!allowed) throw new HttpException('Too many sign-in attempts. Try again in a minute.', 429);
}
