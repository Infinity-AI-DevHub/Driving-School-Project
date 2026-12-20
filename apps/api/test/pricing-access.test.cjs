const { verifiedStaffLogin } = require('./staff-otp-login.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');

const origin = process.env.STAFF_TEST_WEB_ORIGIN ?? 'http://localhost:3000';
const api = process.env.PRICING_TEST_API ?? 'http://localhost:3001/api/v1';

function request(path, { method = 'GET', cookie, body } = {}) {
  return fetch(api + path, {
    method,
    headers: { Origin: origin, ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
}

async function signIn(email, password) {
  assert.ok(email && password, 'Configure disposable pricing test accounts.');
  const result = await request('/staff/login', { method: 'POST', body: { email, password } });
  return verifiedStaffLogin(result,body=>request('/staff/login/verify',{method:'POST',body}),email);
}

test('pricing permissions, chart amounts, and historical registration snapshots', async () => {
  const owner = await signIn(process.env.PRICING_TEST_OWNER, process.env.PRICING_TEST_OWNER_PASSWORD);
  const front = await signIn(process.env.PRICING_TEST_FRONT_DESK, process.env.PRICING_TEST_FRONT_DESK_PASSWORD);
  try {
    assert.equal((await request('/pricing')).status, 401);
    const catalog = await (await request('/pricing', { cookie: front })).json();
    assert.equal(catalog.vehicleClasses.length, 6);
    assert.equal(catalog.packages.length, 36);
    const byId = (id) => catalog.packages.find((item) => item.id === id);
    const total = ({ trainingCharge, governmentCharge }) => trainingCharge + governmentCharge;
    assert.equal(total(byId('b-van-5')), 15950);
    assert.equal(total(byId('a-b1-2-2')), 20350);
    assert.equal(total(byId('a-b1-15-15')), 28500);
    assert.deepEqual(catalog.hourly.map(({ hourlyCharge }) => hourlyCharge), [6000, 3500, 12500]);

    const { id, available, branchOverride, ...data } = byId('a-2');
    const updated = { ...data, trainingCharge: 9000 };
    for (const [path, body] of [
      ['/pricing/classes/A', { label: 'Unauthorized change', active: true }],
      ['/pricing/hourly/car', { label: 'Car', hourlyCharge: 1, active: true }],
      [`/pricing/packages/${id}`, updated],
    ]) {
      assert.equal((await request(path, { method: 'POST', cookie: front, body })).status, 403);
    }

    const branches = await (await request('/staff/branches', { cookie: front })).json();
    const endpoint = `/branches/${branches[0].id}/registrations`;
    const base = {
      requestId: randomUUID(), fullName: 'Pricing Fixture', initialsName: 'P. Fixture',
      address: 'Fixture address', occupation: 'Student', personalPhone: '0700000050', email: 'pricing@example.test',
      registeredOn: '2026-12-03', birthDate: '2000-12-02', sex: 'Prefer not to say',
      nic: 'FIXTURE', nicIssuedOn: '2018-12-02', signedOn: '2026-12-03', signed: true,
      termsAccepted: true, hasLicence: false, outOfDistrict: false, packageId: id, packageRevision: data.revision,
    };
    const register = (body) => request(endpoint, { method: 'POST', cookie: front, body });
    const standard = await register(base);
    assert.equal(standard.status, 201);
    assert.equal((await standard.json()).pricing.total, 11350);

    const discounted = { ...base, requestId: randomUUID(), discountRequested: true };
    const response = await register(discounted);
    assert.equal(response.status, 201);
    const original = await response.json();
    assert.deepEqual([original.pricing.trainingCharge, original.pricing.governmentCharge, original.pricing.discount, original.pricing.total],
      [8100, 3250, 1000, 10350]);
    assert.deepEqual(original.pricing.lessons, [{ code: 'A', label: 'Motorcycle', lessons: 2 }]);

    const change = await request(`/pricing/packages/${id}`, { method: 'POST', cookie: owner, body: updated });
    assert.equal(change.status, 201);
    const changed = (await change.json()).packages.find((item) => item.id === id);
    assert.equal(changed.revision, data.revision + 1);
    assert.equal((await register({ ...base, requestId: randomUUID() })).status, 409);
    assert.deepEqual(await (await register(discounted)).json(), original);

    const next = await register({ ...base, requestId: randomUUID(), packageRevision: changed.revision });
    assert.equal(next.status, 201);
    assert.equal((await next.json()).pricing.total, 12250);

    const inactive = await request('/pricing/classes/A', { method: 'POST', cookie: owner, body: { label: 'Motorcycle', active: false } });
    assert.equal(inactive.status, 201);
    assert.equal((await inactive.json()).packages.find((item) => item.id === id).available, false);
    const availableAfter = await (await request('/pricing', { cookie: front })).json();
    assert.equal(availableAfter.packages.some((item) => item.id === id), false);
    const registrations = await (await request(endpoint, { cookie: front })).json();
    assert.equal(registrations.items.find((item) => item.id === original.id).pricing.total, 10350);
  } finally {
    await Promise.all([owner, front].map((cookie) => request('/staff/logout', { method: 'POST', cookie })));
  }
});
