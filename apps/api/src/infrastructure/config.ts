import { z } from 'zod';

const configSchema = z.object({
  DEMO_LOGIN_ENABLED: z.enum(['false','true']).default('false'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(process.env.NODE_ENV === 'production' ? 4600 : 3001),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).refine((url) => {
    const origin = new URL(url);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
    return origin.origin === url && (origin.protocol === 'https:' || loopback);
  }),
  STUDENT_LOGIN_URL: z.url({ protocol: /^https?$/ }).refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password;
  }).optional(),
  PRIVATE_GEOCODER_SEARCH_URL: z.url({ protocol: /^https?$/ }).refine((value) => {
    const url = new URL(value);
    return !url.username && !url.password && url.hostname !== 'nominatim.openstreetmap.org';
  }).optional(),
  DATABASE_URL: z.url({ protocol: /^mysql$/ }),
  DMT_AUTO_REMINDERS: z.enum(['true', 'false']).default('false'),
  SMS_FLEET_ALERTS_ENABLED: z.enum(['false','true']).default('false'),
  SMS_AUTOMATION_ENABLED: z.enum(['false','true']).default('false'),
  STAFF_OTP_SMTP_HOST: z.string().trim().min(1).default('mail.ruwansiri.com'),
  STAFF_OTP_SMTP_PORT: z.coerce.number().int().refine(port => port===465 || port===587).default(465),
  STAFF_OTP_SMTP_USER: z.email().default('noreply@ruwansiri.com'),
  STAFF_OTP_SMTP_PASSWORD: z.string().min(1).optional(),
  SMS_PROVIDER: z.enum(['disabled', 'textlk']).default('disabled'),
  TEXTLK_API_TOKEN: z.string().trim().optional(),
  TEXTLK_SENDER_ID: z.string().trim().optional(),
  PAYMENT_PROVIDER: z.literal('disabled').default('disabled'),
  WEGAGPS_API_KEY: z.string().trim().regex(/^[!-~]*$/).optional(),
  WEGAGPS_ENABLED: z.enum(["false", "true"]).default("false"),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
}).superRefine((value, context) => {
  if (value.DEMO_LOGIN_ENABLED === 'true') {
    const hosts = ['localhost', '127.0.0.1', '::1', '[::1]'];
    if (!hosts.includes(value.HOST) || !hosts.includes(new URL(value.WEB_ORIGIN).hostname) ||
      !hosts.includes(new URL(value.DATABASE_URL).hostname) || process.env.NODE_ENV === 'production') {
      context.addIssue({ code: 'custom', path: ['DEMO_LOGIN_ENABLED'], message: 'Demo sign-in is local development only' });
    }
  }
  if (value.SMS_PROVIDER !== 'textlk') return;
  if (!value.TEXTLK_API_TOKEN || value.TEXTLK_API_TOKEN === 'API_TOKEN_PLACEHOLDER' || !/^[!-~]+$/.test(value.TEXTLK_API_TOKEN)) {
    context.addIssue({ code: 'custom', path: ['TEXTLK_API_TOKEN'], message: 'Set a valid Text.lk token' });
  }
  if (!value.TEXTLK_SENDER_ID || !/^(?:[A-Za-z0-9 ]{1,11}|\+?\d{7,15})$/.test(value.TEXTLK_SENDER_ID)) {
    context.addIssue({ code: 'custom', path: ['TEXTLK_SENDER_ID'], message: 'Set an approved Text.lk sender ID' });
  }
});

const result = configSchema.safeParse(process.env);
if (!result.success) {
  const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(`Invalid API environment variables: ${fields}`);
}

export const config = result.data;
