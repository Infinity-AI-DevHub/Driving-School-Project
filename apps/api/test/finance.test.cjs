const { verifiedStaffLogin } = require('./staff-otp-login.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { entry, report, bill, match } = require('../dist/finance/contracts');

test('finance rejects invalid transfers, inconsistent postings and inexact amounts', () => {
  const base = { id:randomUUID(), date:'2026-12-01', branch:null, direction:'in', category:'other_income',
    account:randomUUID(), destination:null, amount:10000, description:'Sample', reference:'', counterparty:'', bill:null, refundReceipt:null };
  assert.equal(entry.safeParse(base).success,true);
  assert.equal(entry.safeParse({ ...base, amount:0.01 }).success,false);
  assert.equal(entry.safeParse({ ...base, amount:0 }).success,false);
  assert.equal(entry.safeParse({ ...base, direction:'transfer', category:null, destination:base.account }).success,false);
  assert.equal(entry.safeParse({ ...base, direction:'transfer', category:null, destination:randomUUID() }).success,true);
  assert.equal(entry.safeParse({ ...base, destination:randomUUID() }).success,false);
  assert.equal(entry.safeParse({ ...base, refundReceipt:'123' }).success,false);
});

test('reconciliation, bill dates and report windows are validated', () => {
  const account=randomUUID();
  const base={ account, revision:0, amount:5000, settledOn:'2026-12-10', statementReference:null, reconciledOn:null };
  assert.equal(match.safeParse(base).success,true);
  assert.equal(match.safeParse({ ...base, statementReference:'cash count' }).success,false);
  assert.equal(match.safeParse({ ...base, statementReference:'cash count', reconciledOn:'2026-12-09' }).success,false);
  assert.equal(report.safeParse({ from:'2026-01-01', to:'2027-01-01' }).success,true);
  assert.equal(report.safeParse({ from:'2026-03-02', to:'2026-03-01' }).success,false);
  assert.equal(report.safeParse({ from:'2025-01-01', to:'2027-01-01' }).success,false);
  assert.equal(bill.safeParse({ id:randomUUID(),branch:null,category:'office',supplier:'Supplier',invoice:'INV-01',
    description:'Stationery',issuedOn:'2026-12-10',dueOn:'2026-12-09',amount:1000 }).success,false);
});

test('non-owners cannot read finance data or post a transaction', {
  skip: !process.env.FINANCE_TEST_STAFF || !process.env.FINANCE_TEST_PASSWORD,
}, async () => {
  const api=process.env.FINANCE_TEST_API ?? 'http://localhost:3001/api/v1';
  const headers={ Origin:process.env.STAFF_TEST_WEB_ORIGIN ?? 'http://localhost:3000', 'Content-Type':'application/json' };
  const response=await fetch(api+'/staff/login',{ method:'POST',headers,body:JSON.stringify({ email:process.env.FINANCE_TEST_STAFF,password:process.env.FINANCE_TEST_PASSWORD }) });
  const cookie=await verifiedStaffLogin(response,body=>fetch(api+'/staff/login/verify',{method:'POST',headers,body:JSON.stringify(body)}),process.env.FINANCE_TEST_STAFF);
  try {
    for (const path of ['/settings','/obligations','/ledger?from=2026-12-01&to=2026-12-01','/export?from=2026-12-01&to=2026-12-01','/receipts/manual/'+randomUUID()]) {
      assert.equal((await fetch(api+'/staff/finance'+path)).status,401,path);
      assert.equal((await fetch(api+'/staff/finance'+path,{headers:{Cookie:cookie}})).status,403,path);
    }
    for (const path of ['/accounts','/categories','/bills','/entries','/bills/'+randomUUID()+'/void',
      '/entries/'+randomUUID()+'/reverse','/matches/manual/'+randomUUID(),'/matches/manual/'+randomUUID()+'/remove']) {
      const result=await fetch(api+'/staff/finance'+path,{method:'POST',headers:{...headers,Cookie:cookie},body:'{}'});
      assert.equal(result.status,403,path);
    }
  } finally { await fetch(api+'/staff/logout',{method:'POST',headers:{...headers,Cookie:cookie}}); }
});
