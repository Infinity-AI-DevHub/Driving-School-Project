const { verifiedStaffLogin } = require('./staff-otp-login.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { calculatePay, monthWindow, summarizeAttendance } = require('../dist/hr/calculation');
const { defaultPolicy, policy, profile } = require('../dist/hr/contracts');

const month = monthWindow('2026-11');
const minutes = (count) => count * 60000;
const base = {
  enrolled: true, employeeNumber: 'TEST', jobTitle: 'Test employee', payBasis: 'monthly',
  basicSalary: 52_000_00, dailyRate: 2_000_00, hourlyRate: 500_00, workMinutes: null, overtime: true,
  allowances: [{ label: 'Eligible allowance', amount: 5_000_00, pensionable: true }],
  deductions: [{ label: 'Advance', amount: 1_000_00 }],
};

test('attendance splits at local month and midnight, removes overlap, and tracks open shifts', () => {
  const attendance = summarizeAttendance([
    { start: month.start - minutes(120), end: month.start + minutes(540) },
    { start: month.start + minutes(480), end: month.start + minutes(600) },
    { start: month.end - minutes(120), end: month.end + minutes(120) },
    { start: month.end - minutes(60), end: null },
  ], month.start, month.end, 480, 30);
  assert.deepEqual(attendance, { days: 2, regularMinutes: 570, overtimeMinutes: 90, openShifts: 1, shifts: 4, overlappingShifts: true });
});

test('pay policies and profiles reject invalid employee rates and contribution rates', () => {
  assert.equal(policy.safeParse({ ...defaultPolicy, employeeEpf: 799 }).success, false);
  assert.equal(policy.safeParse({ ...defaultPolicy, employerEtf: 400 }).success, false);
  assert.equal(profile.safeParse({ ...base, payBasis: 'hourly', hourlyRate: 0 }).success, false);
  assert.equal(profile.safeParse({ ...base, enrolled: false, basicSalary: 0 }).success, true);
});

test('monthly payroll includes approved exceptions and keeps employer contributions out of net pay', () => {
  const attendance = { days: 20, regularMinutes: 9600, overtimeMinutes: 120, openShifts: 0, shifts: 20, overlappingShifts: false };
  const adjustments = { overtimeMinutes: 120, unpaidDays: 1.5, apit: 1000_00, earnings: 2000_00, earningsPensionable: false, deductions: 500_00 };
  const result = calculatePay(base, defaultPolicy, attendance, adjustments);
  assert.equal(result.base, 49_000_00);
  assert.equal(result.overtimePay, 1_500_00);
  assert.equal(result.gross, 57_500_00);
  assert.deepEqual([result.epfBasis, result.etfBasis], [54_000_00, 54_000_00]);
  assert.deepEqual([result.employeeEpf, result.employerEpf, result.employerEtf], [4_320_00, 6_480_00, 1_620_00]);
  assert.equal(result.net, 50_680_00);
  assert.equal(result.employerCost, 65_600_00);
});

test('daily and hourly employees use reviewed units and preserve cent rounding', () => {
  const attendance = { days: 2, regularMinutes: 630, overtimeMinutes: 0, openShifts: 0, shifts: 2, overlappingShifts: false };
  const daily = calculatePay({ ...base, payBasis: 'daily' }, defaultPolicy, attendance, { paidDays: 1.5 });
  const hourly = calculatePay({ ...base, payBasis: 'hourly', hourlyRate: 1001 }, defaultPolicy, attendance, { paidMinutes: 61 });
  assert.equal(daily.base, 3_000_00);
  assert.equal(hourly.base, 1018);
});

test('payroll routes reject unauthenticated and non-owner requests', {
  skip: !process.env.HR_TEST_STAFF || !process.env.HR_TEST_PASSWORD,
}, async () => {
  const origin = process.env.HR_TEST_ORIGIN ?? 'http://localhost:3000';
  const api = process.env.HR_TEST_API ?? 'http://localhost:3001/api/v1';
  const headers = { Origin: origin, 'Content-Type': 'application/json' };
  const session = await fetch(api + '/staff/login', {
    method: 'POST', headers, body: JSON.stringify({ email: process.env.HR_TEST_STAFF, password: process.env.HR_TEST_PASSWORD }),
  });
  const cookie=await verifiedStaffLogin(session,body=>fetch(api+'/staff/login/verify',{method:'POST',headers,body:JSON.stringify(body)}),process.env.HR_TEST_STAFF);
  const prefix = api + '/staff/hr/2026-11';
  try {
    assert.equal((await fetch(prefix)).status, 401);
    assert.equal((await fetch(prefix, { headers: { Cookie: cookie } })).status, 403);
    const paths = ['policy', 'employees/00000000-0000-4000-8000-000000000001', 'draft', 'finalize', 'payment'];
    for (const path of paths) {
      const result = await fetch(prefix + '/' + path, { method: 'POST', headers: { ...headers, Cookie: cookie }, body: '{}' });
      assert.equal(result.status, 403, path);
    }
  } finally {
    await fetch(api + '/staff/logout', { method: 'POST', headers: { ...headers, Cookie: cookie } });
  }
});
