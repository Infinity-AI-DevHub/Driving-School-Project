import { z } from 'zod';
import { topicSelection } from './curriculum';
import { studentQr } from '../auth/digital-id';

import { registrationIdSchema } from '../registration/contracts';
const classCode = z.string().trim().min(1).max(32);
export const assignmentSchema = z.object({ registrationId: registrationIdSchema, classCode, instructor: z.uuid(), vehicle: z.uuid() }).strict();
export const creditSchema = z.object({
  registrationId: registrationIdSchema, classCode, lessons: z.number().int().min(1).max(200),
  amount: z.number().positive().max(9999999).multipleOf(.01),
  receipt: z.string().trim().min(1).max(100),
}).strict();
const slotTime = { date: z.iso.date(), hour: z.number().int().min(0).max(23) };
export const slotSchema = z.object({
  branch: z.uuid(), ...slotTime, instructor: z.uuid().optional(), capacity: z.number().int().min(1).max(30).default(1),
}).strict();
export const moveSlotSchema = z.object(slotTime).strict();
export const moveBookingSchema = z.object({ slot: z.uuid() }).strict();
export const bookingSchema = z.object({ slot: z.uuid(), classCode }).strict();
export const scanSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), qr: studentQr }).strict(),
  z.object({
    action: z.literal('complete'), qr: studentQr, topics: topicSelection,
    score: z.number().int().min(0).max(100), comments: z.string().trim().max(500),
  }).strict(),
]);

export const manualSessionSchema = z.object({
  id:z.uuid(), branch:z.uuid(), instructor:z.uuid(), vehicle:z.uuid(), startsAt:z.iso.datetime({offset:true}),
  entries:z.array(z.object({registrationId:registrationIdSchema,startedAt:z.iso.datetime({offset:true}),completedAt:z.iso.datetime({offset:true}),
    periods:z.array(z.object({id:z.uuid(),topic:z.string().trim().min(1).max(255),startedAt:z.iso.datetime({offset:true}),completedAt:z.iso.datetime({offset:true}),comments:z.string().trim().max(500)}).strict()).min(1).max(100).optional(),
    topics:topicSelection,score:z.number().int().min(0).max(100).nullable(),comments:z.string().trim().max(500)}).strict()).min(1).max(30),
}).strict().refine(({entries})=>new Set(entries.map(({registrationId})=>registrationId)).size===entries.length,'Select each student once per session.');

export const drivingActionSchema = z.discriminatedUnion('action', [
  z.object({action:z.literal('start'),id:z.uuid(),topic:z.string().trim().min(1).max(255)}).strict(),
  z.object({action:z.literal('stop'),id:z.uuid(),comments:z.string().trim().max(500)}).strict(),
  z.object({action:z.literal('finish'),score:z.number().int().min(0).max(100).nullable(),comments:z.string().trim().max(500)}).strict(),
]);
