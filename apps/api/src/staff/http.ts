import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import type { ZodType } from 'zod';
import { config } from '../infrastructure/config';

const secure = new URL(config.WEB_ORIGIN).protocol === 'https:';
export const studentCookieName = secure ? '__Host-ruwansiri-student' : 'ruwansiri-student';
const staffCookieName = secure ? '__Host-ruwansiri-staff' : 'ruwansiri-staff';

export function sessionToken(request: IncomingMessage, cookieName = staffCookieName) {
  return request.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${cookieName}=([a-zA-Z0-9_-]{43})(?:;|$)`))?.[1];
}

export function sessionCookie(value: string, age: number, cookieName = staffCookieName) {
  return `${cookieName}=${value}; Max-Age=${age}; Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function verifyOrigin(request: IncomingMessage) {
  if (request.headers.origin !== config.WEB_ORIGIN) throw new ForbiddenException('Request origin is not allowed');
}

export function parse<T>(schema: ZodType<T>, body: unknown) {
  const result = schema.safeParse(body);
  if (!result.success) throw new BadRequestException('Check the submitted fields');
  return result.data;
}

