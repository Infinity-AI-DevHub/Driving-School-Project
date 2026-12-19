import { z } from 'zod';
import { locationPin } from './location-pin';
import { packageId } from '../pricing/contracts';

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => text(max).optional();
const date = z.iso.date().refine((value) => value >= '1900-01-01');
const phone = z.string().trim().regex(/^(?=(?:\D*\d){7,15}\D*$)\+?[\d ()-]+$/).max(28);
const maxId = 18446744073709551615n;

export const branchIdSchema = z.uuid();
export const registrationIdSchema = z.string().regex(/^[1-9]\d{0,19}$/).refine((value) => /^\d+$/.test(value) && BigInt(value) <= maxId);
export const registrationSchema = z.object({
  requestId: z.uuid(),
  enquiryId: z.uuid().optional(),
  legacyReference: optionalText(64),
  registeredOn: date,
  referredBy: optionalText(160),
  theoryMedium: z.enum(['si', 'en', 'ta']).optional(),
  vehicleClasses: optionalText(120),
  packageId: packageId.optional(),
  packageRevision: z.number().int().positive().max(4294967295).optional(),
  discountRequested: z.boolean().optional(),
  initialsName: text(160),
  fullName: text(160),
  address: text(800),
  marketingLocation: locationPin.optional(),
  personalPhone: phone,
  email: z.string().trim().max(254).pipe(z.email()),
  birthDate: date,
  sex: z.enum(['Female', 'Male', 'Other', 'Custom', 'Prefer not to say']),
  customSex: optionalText(100),
  nic: text(32),
  nicIssuedOn: date.optional(),
  passportNumber: optionalText(32),
  passportIssuedOn: date.optional(),
  occupation: text(160),
  officePhone: phone.optional(),
  officeAddress: optionalText(800),
  outOfDistrict: z.boolean(),
  districtWorkplace: optionalText(800),
  hasLicence: z.boolean(),
  requiresGs: z.boolean().optional(),
  requiresServiceLetter: z.boolean().optional(),
  licenceNumber: optionalText(32),
  licenceIssuedOn: date.optional(),
  licenceClasses: optionalText(120),
  signed: z.boolean(),
  termsAccepted: z.boolean(),
  signedOn: date.optional(),
}).strict().superRefine((value, context) => {
  function require(condition: boolean, field: string, message: string) {
    if (!condition) context.addIssue({ code: 'custom', path: [field], message });
  }

  require(value.packageId ? !!value.packageRevision && value.vehicleClasses === undefined :
    !!value.vehicleClasses && value.packageRevision === undefined && value.discountRequested === undefined,
    'packageId', 'Select a training package or supply the vehicle classes for a legacy application.');
  require(value.birthDate <= value.registeredOn, 'birthDate', 'Date of birth must be on or before registration.');
  require(value.signed === Boolean(value.signedOn), 'signedOn', 'Provide the signature date if the learner signed the declaration.');
  if (value.signedOn) require(value.signedOn <= value.registeredOn && value.signedOn >= value.birthDate, 'signedOn', 'Signature date must be between birth and registration.');
  require((value.sex === 'Custom') === Boolean(value.customSex), 'customSex', 'Enter a value only when Custom is selected.');
  require(Boolean(value.passportNumber) === Boolean(value.passportIssuedOn), 'passportNumber', 'Provide both passport number and issue date when applicable.');
  require(value.outOfDistrict || !value.districtWorkplace, 'districtWorkplace', 'Only provide these workplace details for an out-of-district learner.');
  for (const field of ['licenceNumber', 'licenceIssuedOn', 'licenceClasses'] as const) {
    require(value.hasLicence === Boolean(value[field]), field, 'Provide licence details when the learner already holds a licence.');
  }
});

export type RegistrationInput = z.infer<typeof registrationSchema>;
