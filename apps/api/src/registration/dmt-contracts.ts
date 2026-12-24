import { z } from 'zod';
import { dmtEvidenceSchema } from './dmt-updates';

const examDate = z.iso.date().refine((value) => value >= '1900-01-01');
const attempt = z.object({
  date: examDate,
  result: z.enum(['Scheduled', 'Passed', 'Failed', 'Absent', 'Cancelled']),
  reason: z.string().trim().min(1).max(1000).optional(),
  marks: z.number().min(0).max(100).optional(),
}).strict().refine((value) => value.marks === undefined || ['Passed','Failed'].includes(value.result), 'Marks require a recorded result.').refine(value => !value.reason || ['Failed','Absent','Cancelled'].includes(value.result), 'Reason requires an unsuccessful outcome.');

const attempts = z.array(attempt).max(30).refine(
  (rows) => new Set(rows.map(({ date }) => date)).size === rows.length,
  'Each exam date can only appear once per exam type.',
).transform((rows) => [...rows].sort((a, b) => a.date.localeCompare(b.date)));

export const dmtUpdateSchema = z.object({
  revision: z.number().int().min(0).max(4294967294),
  notifyStudent:z.boolean().optional(),
  evidence:dmtEvidenceSchema,
  details: z.object({
    reference: z.string().trim().min(1).max(64).nullable(),
    dsrNumber: z.string().trim().min(1).max(64).nullable().optional(),
    permitNumber: z.string().trim().min(1).max(64).nullable().optional(),
    mtNumber: z.string().trim().min(1).max(64).nullable().optional(),
    busCertificateNumber: z.string().trim().min(1).max(64).nullable().optional(),
    primeMoverCertificateNumber: z.string().trim().min(1).max(64).nullable().optional(),
    certificateNumber: z.string().trim().min(1).max(64).nullable().optional(),
    dsrReceivedOn: examDate.nullable().optional(),
    mtReceivedOn: examDate.nullable().optional(),
    certificateReceivedOn: examDate.nullable().optional(),
    busCertificateReceivedOn: examDate.nullable().optional(),
    primeMoverCertificateReceivedOn: examDate.nullable().optional(),
    permitReceivedOn: examDate.nullable(),
    retestOn: examDate.nullable(),
    written: attempts,
    practical: attempts,
  }).strict(),
}).strict();

export type DmtUpdate = z.infer<typeof dmtUpdateSchema>;
export type DmtDetails = DmtUpdate['details'];

export const emptyDmtDetails: DmtDetails = {
  reference: null, permitReceivedOn: null, retestOn: null, written: [], practical: [],
};

export function certificateWindow(attempts: DmtDetails['practical'], today: string) {
  return attempts.some(attempt => ['Scheduled','Passed','Failed','Absent'].includes(attempt.result) &&
    Date.parse(attempt.date) - Date.parse(today) <= 7 * 86_400_000);
}
