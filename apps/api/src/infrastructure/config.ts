import { z } from 'zod';

const configSchema = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).refine((url) => {
    const origin = new URL(url);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
    return origin.origin === url && (origin.protocol === 'https:' || loopback);
  }),
  DATABASE_URL: z.url({ protocol: /^mysql$/ }),
  SMS_PROVIDER: z.enum(['disabled', 'textlk']).default('disabled'),
  TEXTLK_API_TOKEN: z.string().trim().optional(),
  TEXTLK_SENDER_ID: z.string().trim().optional(),
  PAYMENT_PROVIDER: z.literal('disabled').default('disabled'),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
}).superRefine((value, context) => {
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
