import { z } from 'zod';

const examDate = z.iso.date().refine((value) => value >= '1900-01-01');
const attempt = z.object({
  date: examDate,
  result: z.enum(['Scheduled', 'Passed', 'Failed', 'Absent', 'Cancelled']),
}).strict();

const attempts = z.array(attempt).max(30).refine(
  (rows) => new Set(rows.map(({ date }) => date)).size === rows.length,
  'Each exam date can only appear once per exam type.',
).transform((rows) => [...rows].sort((a, b) => a.date.localeCompare(b.date)));

export const dmtUpdateSchema = z.object({
  revision: z.number().int().min(0).max(4294967294),
  details: z.object({
    reference: z.string().trim().min(1).max(64).nullable(),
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
