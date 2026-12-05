import { z } from 'zod';
import { studentQr } from '../auth/digital-id';

import { registrationIdSchema } from '../registration/contracts';
const classCode = z.string().trim().min(1).max(32);
export const assignmentSchema = z.object({ registrationId: registrationIdSchema, classCode, instructor: z.uuid(), vehicle: z.uuid() }).strict();
export const creditSchema = z.object({
  registrationId: registrationIdSchema, classCode, lessons: z.number().int().min(1).max(200),
  amount: z.number().positive().max(9999999).multipleOf(.01),
  receipt: z.string().trim().min(1).max(100),
}).strict();
export const slotSchema = z.object({
  branch: z.uuid(), date: z.iso.date(), hour: z.number().int().min(0).max(23), instructor: z.uuid().optional(),
}).strict();
export const bookingSchema = z.object({ slot: z.uuid(), classCode }).strict();
export const topics = [
  'Dashboard',
  'Gears, clutch, brake and accelerator',
  'Start, drive and brake',
  'Turns',
  'Drive on the road',
  'Reverse (straight and turn)',
  'Road signals',
] as const;

export const scanSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), qr: studentQr }).strict(),
  z.object({
    action: z.literal('complete'), qr: studentQr, topics: z.array(z.enum(topics)).min(1).max(topics.length)
      .refine((items) => new Set(items).size === items.length),
    score: z.number().int().min(0).max(100), comments: z.string().trim().max(500),
  }).strict(),
]);
