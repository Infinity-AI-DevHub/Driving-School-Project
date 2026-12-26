const { verifiedStaffLogin } = require('./staff-otp-login.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');

const origin = process.env.STAFF_TEST_WEB_ORIGIN ?? 'http://localhost:3000';
const api = process.env.FLEET_TEST_API ?? 'http://localhost:3001/api/v1';
const password = process.env.FLEET_TEST_PASSWORD;

function request(path, { method = 'GET', cookie, body, requestOrigin = origin } = {}) {
  return fetch(api + path, {
    method,
    headers: { Origin: requestOrigin, ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
}

async function signIn(email) {
  assert.ok(email && password, 'Configure disposable staff fixture accounts.');
  const login = await request('/staff/login', { method: 'POST', body: { email, password } });
  return verifiedStaffLogin(login,body=>request('/staff/login/verify',{method:'POST',body}),email);
}

test('fleet permissions, maintenance state and fuel records', async () => {
  const frontDesk = await signIn(process.env.FLEET_TEST_FRONT_DESK);
  const mainOffice = await signIn(process.env.FLEET_TEST_MAIN_OFFICE);
  const owner = await signIn(process.env.FLEET_TEST_OWNER);
  try {
    const branches = await (await request('/staff/branches', { cookie: frontDesk })).json();
    assert.equal(branches.length, 1);
    const base = `/branches/${branches[0].id}/fleet`;
    const other = `/branches/${randomUUID()}/fleet`;
    const vehicle = {
      id: randomUUID(), plate: `TEST-${randomUUID().slice(0, 8)}`, make: 'Fixture', model: 'Training',
      vehicleClass: 'B', fuelType: 'Petrol', startingOdometer: 2000,
    };
    assert.equal((await request(base)).status, 401);
    assert.equal((await request(other, { cookie: frontDesk })).status, 403);
    assert.equal((await request(base, { method: 'POST', cookie: mainOffice, body: vehicle })).status, 403);
    assert.equal((await request(base, { method: 'POST', cookie: owner, body: vehicle, requestOrigin: 'https://other.example' })).status, 403);
    assert.equal((await request(base, { method: 'POST', cookie: frontDesk, body: vehicle })).status, 403);
    assert.equal((await request(base, { method: 'POST', cookie: owner, body: vehicle })).status, 201);
    const duplicatePlate = { ...vehicle, id: randomUUID(), plate: vehicle.plate.replace('-', ' ').toLowerCase() };
    assert.equal((await request(base, { method: 'POST', cookie: owner, body: duplicatePlate })).status, 409);

    const path = `${base}/${vehicle.id}`;
    const job = { id: randomUUID(), kind: 'Repair', description: 'Fixture repair', dueDate: '2026-12-12' };
    const fuel = { id: randomUUID(), filledOn: '2026-12-05', odometer: 2100, litres: '15.250', totalCost: '5000.00', receiptReference: 'F-001' };
    assert.equal((await request(`${path}/maintenance`, { method: 'POST', cookie: mainOffice, body: job })).status, 201);
    assert.equal((await request(`${path}/fuel`, { method: 'POST', cookie: frontDesk, body: { ...fuel, odometer: 1999 } })).status, 400);
    const receipt = (await require('sharp')({create:{width:64,height:64,channels:3,background:'#bbb'}}).jpeg().toBuffer()).toString('base64');
    const competing = await Promise.all([frontDesk, mainOffice].map(cookie => request(`${path}/fuel`, { method: 'POST', cookie, body: {...fuel,receipt} })));
    assert.deepEqual(competing.map(({ status }) => status).sort(), [201, 409]);
    const update = `${path}/maintenance/${job.id}`;
    assert.equal((await request(update, { method: 'POST', cookie: frontDesk, body: { status: 'In service' } })).status, 201);
    const before = await (await request(base, { cookie: mainOffice })).json();
    assert.equal(before.find(({ id }) => id === vehicle.id).inService, 1);
    const completion = { status: 'Completed', completedOn: '2026-12-13', odometer: 2150, cost: '1200.50', receiptReference: 'M-001' };
    assert.equal((await request(update, { method: 'POST', cookie: frontDesk, body: {...completion,receipt} })).status, 201);
    assert.equal((await request(update, { method: 'POST', cookie: frontDesk, body: { status: 'Cancelled' } })).status, 409);
    const after = await (await request(base, { cookie: mainOffice })).json();
    assert.equal(Number(after.find(({ id }) => id === vehicle.id).currentOdometer), 2150);
    assert.equal(after.find(({ id }) => id === vehicle.id).nextServiceOn, null);
    const details = await (await request(path, { cookie: mainOffice })).json();
    assert.equal(details.maintenance[0].status, 'Completed');
    assert.equal(details.maintenance[0].cost, '1200.50');
    assert.equal(details.fuel.length, 1);
    assert.equal(details.totals.litres, '15.250');
    assert.equal(details.totals.fuelCost, '5000.00');
  } finally {
    await Promise.all([frontDesk, mainOffice, owner].map((cookie) => request('/staff/logout', { method: 'POST', cookie })));
  }
});
