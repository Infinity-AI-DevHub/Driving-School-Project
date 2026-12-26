import { z } from 'zod';

export const date = z.iso.date();
export const sources = ['learner', 'training', 'fuel', 'maintenance', 'handover', 'payroll', 'manual'] as const;
export const source = z.enum(sources);
export const sourceId = z.string().regex(/^[a-z0-9:-]{1,65}$/i);
const id = z.uuid();
const category = z.string().regex(/^[a-z0-9_]{1,40}$/);
const text = (limit: number) => z.string().trim().min(1).max(limit);
const optional = (limit: number) => z.string().trim().max(limit);
const money = z.number().int().positive().max(999_999_999_999);
export const report = z.object({
  from: date, to: date, branch: z.union([id, z.literal('central')]).optional(),
  source: source.optional(), direction: z.enum(['in','out','transfer']).optional(),
  status: z.enum(['settled','pending','unassigned','unreconciled','reconciled']).optional(),
  account: id.optional(), q: optional(100).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
}).strict().refine(({ from, to }) => from <= to && Date.parse(to) - Date.parse(from) <= 366 * 86400000,
  'Choose a valid date range of up to one year.');

export const account = z.object({
  id, name: text(100), kind: z.enum(['cash','bank','clearing']), branch: id.nullable(),
  openedOn: date, opening: z.number().int().min(-999_999_999_999).max(999_999_999_999),
}).strict();
export const newCategory = z.object({ code: category, name: text(100), direction: z.enum(['in','out']) }).strict();
export const bill = z.object({
  id, branch: id.nullable(), category, supplier: text(150), invoice: text(120), description: text(250),
  issuedOn: date, dueOn: date, amount: money,
}).strict().refine((row) => row.dueOn >= row.issuedOn, 'The due date must be on or after the invoice date.');
export const entry = z.object({
  id, date, branch: id.nullable(), direction: z.enum(['in','out','transfer']), category: category.nullable(),
  account: id, destination: id.nullable(), amount: money, description: text(250), reference: optional(150),
  counterparty: optional(150), bill: id.nullable(), refundReceipt: z.string().regex(/^\d{1,20}$/).nullable(),
  receipt: z.string().max(125000).optional(),
}).strict().refine((row) => row.direction === 'transfer'
  ? !row.category && !!row.destination && row.destination !== row.account && !row.bill && !row.refundReceipt
  : !!row.category && !row.destination && (!row.bill || (row.direction === 'out' && !row.refundReceipt))
    && (row.refundReceipt === null || (row.category === 'refund' && row.direction === 'out')),
'Choose the account and category for this transaction.');
export const vehicleExpenseCategories = ['fuel','maintenance','repair','parking','toll','vehicle_other'];
export const restrictedExpenseCategories = ['drawings','refund','loan_repayment','wages','epf','etf','apit'];
export const branchExpense = z.object({
  id,date,category,account:id,amount:money,description:text(250),
  reference:optional(150),counterparty:optional(150),vehicle:id.nullable(),
  receipt:z.string().min(1).max(125000),
}).strict().refine(input=>!restrictedExpenseCategories.includes(input.category) &&
  (!vehicleExpenseCategories.includes(input.category) || Boolean(input.vehicle)),
  'Select an expense category and a vehicle for vehicle expenses.');

export const reverse = z.object({ id, date, reason: text(180) }).strict();
export const match = z.object({
  revision: z.number().int().min(0).max(4294967294), amount: money, account: id, settledOn: date,
  statementReference: text(150).nullable(), reconciledOn: date.nullable(),
}).strict().refine(({ reconciledOn, statementReference, settledOn }) =>
  (reconciledOn === null) === (statementReference === null) && (reconciledOn === null || reconciledOn >= settledOn),
'Enter a statement reference and reconciliation date together.');
