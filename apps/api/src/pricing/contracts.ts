import { z } from 'zod';

const text = (max: number) => z.string().trim().min(1).max(max);
const amount = z.number().int().min(0).max(10_000_000);
export const classCode = text(16).pipe(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 ()-]*$/));
export const packageId = z.string().regex(/^[a-z0-9-]{1,36}$/);
export const classInput = z.object({ label: text(100), active: z.boolean() }).strict();
export const hourlyInput = z.object({ label: text(100), hourlyCharge: amount.min(1), active: z.boolean() }).strict();
const priceFields = {
  trainingCharge:amount,
  governmentCharge:amount,
  discount:amount,
  discountPercent:z.number().min(0).max(100).multipleOf(.01).nullish(),
};
const validDiscount = ({discount,discountPercent,trainingCharge}: {discount:number;discountPercent?:number|null;trainingCharge:number}) =>
  discountPercent == null ? discount <= trainingCharge : discount === 0;
const revision = z.number().int().min(0).max(4294967294);
export const branchPackageInput = z.object({ price:z.object(priceFields).strict().refine(validDiscount).nullable(),revision }).strict();
export const branchHourlyInput = z.object({ hourlyCharge:amount.min(1).nullable() }).strict();
export const packageInput = z.object({
  label: text(140),
  lessons: z.array(z.object({ code: classCode, lessons: z.number().int().min(1).max(200) }).strict()).min(1).max(6),
  ...priceFields,
  active: z.boolean(),
  revision,
}).strict().refine((input) =>
  new Set(input.lessons.map(({ code }) => code)).size === input.lessons.length && validDiscount(input),
);

export type ClassInput = z.infer<typeof classInput>;
export type HourlyInput = z.infer<typeof hourlyInput>;
export type PackageInput = z.infer<typeof packageInput>;
export type PricingSnapshot = {
  packageId: string;
  revision: number;
  label: string;
  lessons: { code: string; label: string; lessons: number }[];
  trainingCharge: number;
  governmentCharge: number;
  discount: number;
  discountPercent?: number;
  total: number;
};
