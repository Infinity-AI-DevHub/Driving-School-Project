import type { Adjustment, Policy, Profile } from './contracts';

export type Attendance = { days: number; regularMinutes: number; overtimeMinutes: number; openShifts: number; shifts: number; overlappingShifts: boolean };
export type Shift = { start: number; end: number | null };
const minute = 60_000;
const day = 86_400_000;

export function monthWindow(month: string) {
  const start = Date.parse(`${month}-01T00:00:00+05:30`);
  const [year, monthNumber] = month.split('-').map(Number);
  return { start, end: Date.UTC(year, monthNumber, 1) - 330 * minute };
}

export function summarizeAttendance(shifts: Shift[], start: number, end: number, workMinutes: number, breakMinutes: number): Attendance {
  const workByDay = new Map<number, number>();
  let openShifts = 0;
  let coveredUntil = start;
  let overlappingShifts = false;
  for (const shift of [...shifts].sort((a, b) => a.start - b.start)) {
    if (shift.end === null) { openShifts++; continue; }
    const shiftEnd = Math.min(shift.end, end);
    const shiftStart = Math.max(start, shift.start);
    if (shiftEnd <= shiftStart) continue;
    overlappingShifts ||= shiftStart < coveredUntil;
    let cursor = Math.max(shiftStart, coveredUntil);
    while (cursor < shiftEnd) {
      const index = Math.floor((cursor - start) / day);
      const finish = Math.min(shiftEnd, start + (index + 1) * day);
      workByDay.set(index, (workByDay.get(index) ?? 0) + finish - cursor);
      cursor = finish;
    }
    coveredUntil = Math.max(coveredUntil, shiftEnd);
  }
  let regularMinutes = 0;
  let overtimeMinutes = 0;
  let paidDays = 0;
  for (const elapsed of workByDay.values()) {
    const minutes = Math.max(0, Math.floor(elapsed / minute) - breakMinutes);
    if (minutes > 0) paidDays++;
    regularMinutes += Math.min(workMinutes, minutes);
    overtimeMinutes += Math.max(0, minutes - workMinutes);
  }
  return { days: paidDays, regularMinutes, overtimeMinutes, openShifts, shifts: shifts.length, overlappingShifts };
}

export function calculatePay(profile: Profile, policy: Policy, attendance: Attendance, adjustment?: Adjustment) {
  const workMinutes = profile.workMinutes ?? policy.workMinutes;
  const paidMinutes = adjustment?.paidMinutes ?? attendance.regularMinutes;
  const paidDays = adjustment?.paidDays ?? attendance.days;
  const overtimeMinutes = adjustment?.overtimeMinutes ?? attendance.overtimeMinutes;
  const unpaidDays = adjustment?.unpaidDays ?? 0;
  const base = profile.payBasis === 'monthly'
    ? Math.round(profile.basicSalary * Math.max(0, policy.monthlyWorkDays - unpaidDays) / policy.monthlyWorkDays)
    : profile.payBasis === 'daily'
      ? profile.dailyRate * paidDays
      : Math.round(profile.hourlyRate * paidMinutes / 60);
  const hourly = profile.hourlyRate || (profile.payBasis === 'daily' ? profile.dailyRate : profile.basicSalary / policy.monthlyWorkDays) * 60 / workMinutes;
  const overtimePay = profile.overtime ? Math.round(hourly * overtimeMinutes * policy.overtimeMultiplier / 6000) : 0;
  const allowances = profile.allowances.reduce((sum, item) => sum + item.amount, 0);
  const earnings = adjustment?.earnings ?? 0;
  const gross = base + overtimePay + allowances + earnings;
  const eligible = base + profile.allowances.reduce((sum, item) => sum + (item.pensionable ? item.amount : 0), 0)
    + (adjustment?.earningsPensionable ? earnings : 0);
  const bases = { basic: base, eligible, gross };
  const contribution = (basis: number, rate: number) => Math.round(basis * rate / 10000);
  const employeeEpf = contribution(bases[policy.epfBasis], policy.employeeEpf);
  const employerEpf = contribution(bases[policy.epfBasis], policy.employerEpf);
  const employerEtf = contribution(bases[policy.etfBasis], policy.employerEtf);
  const apit = adjustment?.apit ?? 0;
  const otherDeductions = (adjustment?.deductions ?? 0) + profile.deductions.reduce((sum, item) => sum + item.amount, 0);
  const net = gross - employeeEpf - apit - otherDeductions;
  return { paidMinutes, paidDays, overtimeMinutes, unpaidDays, base, overtimePay, allowances, earnings, gross,
    epfBasis: bases[policy.epfBasis], etfBasis: bases[policy.etfBasis], employeeEpf, employerEpf, employerEtf, apit,
    otherDeductions, net, employerCost: gross + employerEpf + employerEtf };
}
