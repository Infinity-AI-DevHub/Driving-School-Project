import { z } from 'zod';

const text = (limit: number) => z.string().trim().min(1).max(limit);
const date = z.iso.date().refine((value) => value >= '1900-01-01');
const odometer = z.number().int().min(0).max(9_999_999);
const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
export const fleetId = z.uuid();

export const vehicleSchema = z.object({
  id: fleetId,
  branchIds: z.array(fleetId).max(50).refine(ids => new Set(ids).size === ids.length).optional(),
  plate: text(24).transform((value) => value.toUpperCase()),
  make: text(60),
  model: text(60),
  vehicleClass: text(32),
  fuelType: z.enum(['Petrol', 'Diesel', 'Hybrid', 'Electric', 'Other']),
  startingOdometer: odometer,
}).strict().refine(({ plate }) => plate.length <= 24 && /^[A-Z0-9][A-Z0-9 -]+[A-Z0-9]$/.test(plate), {
  path: ['plate'], message: 'Use a vehicle plate number with letters, numbers, spaces or hyphens.',
});

export const maintenanceSchema = z.object({
  id: fleetId,
  kind: z.enum(['Maintenance', 'Repair']),
  description: text(500),
  dueDate: date,
}).strict();

const receiptEvidence = z.string().min(1).max(125000);

export const maintenanceUpdateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.enum(['In service', 'Cancelled']) }).strict(),
  z.object({
    status: z.literal('Completed'),
    completedOn: date,
    odometer: odometer.optional(),
    cost: money.optional(),
    receiptReference: text(100).optional(),
    receipt:receiptEvidence.optional(),
  }).strict().refine(value=>!(Number(value.cost)>0) || Boolean(value.receipt),'Attach receipt evidence for a paid expense.'),
]);

export const fuelSchema = z.object({
  id: fleetId,
  filledOn: date,
  odometer,
  litres: z.string().regex(/^\d{1,5}(\.\d{1,3})?$/).refine((value) => Number(value) > 0),
  totalCost: money.refine((value) => Number(value) > 0),
  receipt:receiptEvidence,
  receiptReference: text(100).optional(),
  notes: text(500).optional(),
}).strict();

export type VehicleInput = z.infer<typeof vehicleSchema>;
export type MaintenanceInput = z.infer<typeof maintenanceSchema>;
export type MaintenanceUpdate = z.infer<typeof maintenanceUpdateSchema>;
export type FuelInput = z.infer<typeof fuelSchema>;
