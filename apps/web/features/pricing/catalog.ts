export type VehicleClass = { code: string; label: string; active: boolean };
export type TrainingPackage = {
  id: string;
  label: string;
  lessons: { code: string; lessons: number }[];
  trainingCharge: number;
  governmentCharge: number;
  discount: number;
  discountPercent?:number|null;
  branchOverride?:boolean;
  revision: number;
  active: boolean;
  available: boolean;
};
export type HourlyRate = { id: string; label: string; hourlyCharge: number; active: boolean; branchOverride?:boolean };
export type Catalog = { vehicleClasses: VehicleClass[]; packages: TrainingPackage[]; hourly: HourlyRate[] };

const currency = new Intl.NumberFormat('en-LK', { maximumFractionDigits: 0 });
export const lkr = (amount: number) => `LKR ${currency.format(amount)}`;
export const lessonPlan = (item: TrainingPackage) => item.lessons.map(({ code, lessons }) => `${code}: ${lessons}`).join(' · ');
