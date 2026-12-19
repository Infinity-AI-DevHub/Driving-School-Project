import { z } from 'zod';

export const month = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);
const money = z.number().int().min(0).max(100_000_000_00);
const revision = z.number().int().min(0).max(4294967294);
const bps = z.number().int().min(0).max(10000);
const note = z.string().trim().min(1).max(240);

export const policy = z.object({
  employeeEpf: bps.min(800),
  employerEpf: bps.min(1200),
  employerEtf: z.literal(300),
  epfBasis: z.enum(['basic', 'eligible', 'gross']),
  etfBasis: z.enum(['basic', 'eligible', 'gross']),
  overtimeMultiplier: z.number().int().min(100).max(1000),
  workMinutes: z.number().int().min(60).max(1440),
  monthlyWorkDays: z.number().int().min(1).max(31),
  breakMinutes: z.number().int().min(0).max(180),
}).strict();

export const profile = z.object({
  enrolled: z.boolean(),
  employeeNumber: z.string().trim().max(60),
  jobTitle: z.string().trim().max(100),
  payBasis: z.enum(['monthly', 'daily', 'hourly']),
  basicSalary: money,
  dailyRate: money,
  hourlyRate: money,
  workMinutes: z.number().int().min(60).max(1440).nullable(),
  overtime: z.boolean(),
  allowances: z.array(z.object({ label: note, amount: money, pensionable: z.boolean() }).strict()).max(20),
  deductions: z.array(z.object({ label: note, amount: money }).strict()).max(20),
}).strict().refine((p) => !p.enrolled || ({
  monthly: p.basicSalary, daily: p.dailyRate, hourly: p.hourlyRate,
}[p.payBasis] > 0), 'Enter a positive rate for the selected pay basis.');

export const policySave = z.object({ revision, settings: policy }).strict();
export const profileSave = z.object({ revision, settings: profile }).strict();

export const adjustments = z.array(z.object({
  staffId: z.uuid(),
  paidMinutes: z.number().int().min(0).max(44640).nullable(),
  paidDays: z.number().multipleOf(0.5).min(0).max(31).nullable(),
  overtimeMinutes: z.number().int().min(0).max(44640).nullable(),
  unpaidDays: z.number().multipleOf(0.5).min(0).max(31),
  apit: money,
  earnings: money,
  earningsPensionable: z.boolean(),
  deductions: money,
  note,
}).strict()).max(1000).refine((rows) => new Set(rows.map((row) => row.staffId)).size === rows.length);
export const draftSave = z.object({ revision, adjustments }).strict();
export const finalize = z.object({ revision }).strict();
export const pay = finalize.extend({ reference: note.max(160) });

export type Policy = z.infer<typeof policy>;
export type Profile = z.infer<typeof profile>;
export type Adjustment = z.infer<typeof adjustments>[number];

export const defaultPolicy: Policy = {
  employeeEpf: 800, employerEpf: 1200, employerEtf: 300,
  epfBasis: 'eligible', etfBasis: 'eligible', overtimeMultiplier: 150,
  workMinutes: 480, monthlyWorkDays: 26, breakMinutes: 0,
};
