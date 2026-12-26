import { z } from 'zod';
import { sriLankanMobile } from '../messaging/textlk';
import { registrationIdSchema } from '../registration/contracts';

export const roles = ['instructor', 'front_desk', 'main_office', 'owner'] as const;
export type StaffRole = typeof roles[number];
export const instructorTitleSchema = z.enum(['assistant', 'instructor', 'senior']);
export type InstructorTitle = z.infer<typeof instructorTitleSchema>;

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const displayNameSchema = z.string().trim().min(1).max(120);
export const passwordSchema = z.string().min(6).max(128);
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
}).strict();

export const staffMobileSchema = z.string().trim().max(28).transform(sriLankanMobile)
  .pipe(z.string({error:'Enter a valid Sri Lankan mobile number.'}));
export const staffOtpSchema = z.object({challenge:z.string().regex(/^[A-Za-z0-9_-]{43}$/),code:z.string().regex(/^\d{6}$/)}).strict();

const staffFields = z.object({
  email: emailSchema,
  displayName: displayNameSchema,
  mobile: staffMobileSchema.optional(),
  role: z.enum(roles),
  instructorTitle: instructorTitleSchema.optional(),
  classCodes: z.array(z.string().trim().min(1).max(16)).max(50).optional(),
  branchIds: z.array(z.uuid()).max(50),
}).strict();

function validAccess({ role, branchIds, instructorTitle, classCodes }: z.infer<typeof staffFields>) {
  if (classCodes && (new Set(classCodes).size !== classCodes.length || (role !== 'instructor' && classCodes.length))) return false;
  if (instructorTitle && role !== 'instructor') return false;
  if (new Set(branchIds).size !== branchIds.length) return false;
  if (role === 'front_desk' || role === 'main_office') return branchIds.length === 1;
  return role === 'owner' ? branchIds.length === 0 : branchIds.length > 0;
}

export const temporaryStaffPasswordSchema = passwordSchema.refine(value=>value===value.trim() && !/[\r\n]/.test(value));
export const staffSchema = staffFields.extend({ password: temporaryStaffPasswordSchema, mobile:staffMobileSchema }).refine(validAccess).refine(input=>input.role !== 'instructor' || Boolean(input.classCodes?.length));
export const staffEditSchema = staffFields.refine(validAccess);

export const studentDirectorySchema = z.object({
  search: z.string().trim().max(160).optional(),
  branch: z.uuid().optional(),
  before: registrationIdSchema.optional(),
}).strict();

export const studentEditSchema = z.object({
  fullName: z.string().trim().min(1).max(160),
  initialsName: z.string().trim().min(1).max(160),
  email: emailSchema,
  mobile: z.string().trim().max(28).transform((value) => sriLankanMobile(value))
    .pipe(z.string({ error: 'Enter a valid Sri Lankan mobile number.' })),
}).strict();

export const branchSchema = z.object({ name: displayNameSchema }).strict();

export type StaffEdit = z.infer<typeof staffEditSchema>;
export type StudentEdit = z.infer<typeof studentEditSchema>;
export type StudentDirectoryQuery = z.infer<typeof studentDirectorySchema>;
export type StaffInput = z.infer<typeof staffSchema>;
