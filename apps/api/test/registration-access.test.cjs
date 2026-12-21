const { verifiedStaffLogin } = require('./staff-otp-login.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');

const origin = process.env.STAFF_TEST_WEB_ORIGIN ?? 'http://localhost:3000';
const base = process.env.REGISTRATION_TEST_API ?? 'http://localhost:3001/api/v1';
const password = process.env.REGISTRATION_TEST_PASSWORD;

function request(path, { method = 'GET', cookie, body } = {}) {
  return fetch(base + path, {
    method,
    headers: { Origin: origin, ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
}

async function signIn(email) {
  assert.ok(email && password, 'Configure disposable registration test accounts.');
  const response = await request('/staff/login', { method: 'POST', body: { email, password } });
  return verifiedStaffLogin(response,body=>request('/staff/login/verify',{method:'POST',body}),email);
}

test('online payments remain disabled while a provider is pending', async () => {
  const response = await request('/payments/availability');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { provider: 'disabled', onlineCheckout: false });
});

test('registration and cards enforce branch and role boundaries and tolerate retries', async () => {
  const frontDesk = await signIn(process.env.REGISTRATION_TEST_FRONT_DESK);
  const mainOffice = await signIn(process.env.REGISTRATION_TEST_MAIN_OFFICE);
  try {
    const branches = await (await request('/staff/branches', { cookie: frontDesk })).json();
    assert.equal(branches.length, 1);
    const endpoint = `/branches/${branches[0].id}/registrations`;
    const unrelated = `/branches/${randomUUID()}/registrations`;
    const application = {
      requestId: randomUUID(), fullName: 'Fictional Learner', initialsName: 'F. Learner',
      address: 'Sample Address', occupation: 'Student', vehicleClasses: 'B', personalPhone: '0700000000',
      email: 'fixture@example.test', registeredOn: '2026-12-01', birthDate: '2000-12-02',
      sex: 'Prefer not to say', nic: 'FIXTURE', nicIssuedOn: '2018-12-02',
      signedOn: '2026-12-01', signed: true, termsAccepted: true, hasLicence: false, outOfDistrict: false,
    };
    assert.equal((await request(endpoint)).status, 401);
    assert.equal((await request(unrelated, { cookie: frontDesk })).status, 403);
    assert.equal((await request(unrelated, { method: 'POST', cookie: frontDesk, body: application })).status, 403);
    assert.equal((await request(unrelated, { method: 'POST', cookie: mainOffice, body: application })).status, 404);
    assert.equal((await request(endpoint, { method: 'POST', cookie: frontDesk, body: { ...application, sex: 'Custom' } })).status, 400);
    const responses = await Promise.all([1, 2].map(() => request(endpoint, { method: 'POST', cookie: mainOffice, body: application })));
    const registrations = await Promise.all(responses.map(async (response) => {
      assert.equal(response.status, 201);
      return response.json();
    }));
    const [registration, retry] = registrations;
    assert.match(registration.reference, /^RS-\d+$/);
    assert.deepEqual(registration, retry);
    assert.equal((await request(endpoint, { method: 'POST', cookie: mainOffice, body: { ...application, fullName: 'Changed' } })).status, 409);
    const cardEndpoint = `${endpoint}/${registration.id}/card`;
    assert.equal((await request(cardEndpoint, { cookie: mainOffice })).status, 404);
    assert.equal((await request(cardEndpoint, { method: 'POST', cookie: mainOffice })).status, 201);
    assert.equal((await request(`${unrelated}/${registration.id}/card`, { method: 'POST', cookie: mainOffice })).status, 404);
    assert.equal((await request(`${unrelated}/${registration.id}/card`, { method: 'POST', cookie: frontDesk })).status, 403);
    const cards = await Promise.all([1, 2].map(async () => {
      const response = await request(cardEndpoint, { method: 'POST', cookie: frontDesk });
      assert.equal(response.status, 201);
      return response.json();
    }));
    assert.ok(cards[0].cardIssuedAt);
    assert.deepEqual(cards[0], cards[1]);
    assert.equal((await request(cardEndpoint)).status, 401);
    assert.equal((await request(`${unrelated}/${registration.id}/card`, { cookie: frontDesk })).status, 403);
    const cardResponse = await request(cardEndpoint, { cookie: mainOffice });
    assert.equal(cardResponse.status, 200);
    const printedCard = await cardResponse.json();
    assert.deepEqual([printedCard.address, printedCard.telephone, printedCard.nic], [application.address, application.personalPhone, application.nic]);
    assert.equal(Object.hasOwn(printedCard, 'email'), false);
    const dmt = `${endpoint}/${registration.id}/dmt`;
    const update = {
      revision: 0,
      details: {
        reference: 'SM/MT/DEMO', permitReceivedOn: '2026-12-05', retestOn: '2026-12-21',
        written: [{ date: '2026-12-04', result: 'Passed' }],
        practical: [{ date: '2026-12-11', result: 'Failed' }, { date: '2026-12-12', result: 'Cancelled' }],
      },
    };
    assert.equal((await request(dmt, { cookie: frontDesk })).status, 403);
    assert.equal((await request(dmt, { method: 'POST', cookie: frontDesk, body: update })).status, 403);
    assert.equal((await request(`${unrelated}/${registration.id}/dmt`, { cookie: mainOffice })).status, 404);
    assert.equal((await (await request(dmt, { cookie: mainOffice })).json()).revision, 0);
    const savedResponse = await request(dmt, { method: 'POST', cookie: mainOffice, body: update });
    assert.equal(savedResponse.status, 201);
    const savedDmt = await savedResponse.json();
    assert.equal(savedDmt.revision, 1);
    assert.deepEqual(savedDmt.details, update.details);
    assert.deepEqual(await (await request(dmt, { method: 'POST', cookie: mainOffice, body: update })).json(), savedDmt);
    const stale = { ...update, details: { ...update.details, reference: 'Stale edit' } };
    assert.equal((await request(dmt, { method: 'POST', cookie: mainOffice, body: stale })).status, 409);
    const duplicateDates = { revision: 1, details: { ...update.details, written: [...update.details.written, ...update.details.written] } };
    assert.equal((await request(dmt, { method: 'POST', cookie: mainOffice, body: duplicateDates })).status, 400);
    const updatedCard = await (await request(cardEndpoint, { cookie: frontDesk })).json();
    assert.deepEqual(updatedCard.dmt, {
      reference: 'SM/MT/DEMO', retestOn: '2026-12-21', writtenDates: ['2026-12-04'], practicalDates: ['2026-12-11'],
    });
    if (process.env.REGISTRATION_TEST_SKIP_SMS !== '1') {
      const smsEndpoint = `${dmt}/sms`;
      const smsDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Colombo' })
        .format(new Date(Date.now() + 7 * 86400000));
      const scheduled = { revision: 1, details: { ...update.details, retestOn: smsDate } };
      assert.equal((await request(dmt, { method: 'POST', cookie: mainOffice, body: scheduled })).status, 201);
      const notice = { examType: 'retest', date: smsDate };
      assert.equal((await request(smsEndpoint, { method: 'POST', cookie: frontDesk, body: notice })).status, 403);
      assert.equal((await request(`${unrelated}/${registration.id}/dmt/sms`, { method: 'POST', cookie: mainOffice, body: notice })).status, 404);
      const { smsEnabled } = await (await request(dmt, { cookie: mainOffice })).json();
      assert.equal(smsEnabled, process.env.REGISTRATION_TEST_SMS_STUB === '1',
        'Use a disabled gateway for this suite or explicitly enable a locally intercepted SMS provider.');
      const sends = await Promise.all([1, 2].map(() => request(smsEndpoint, { method: 'POST', cookie: mainOffice, body: notice })));
      if (process.env.REGISTRATION_TEST_SMS_STUB === '1') {
        for (const response of sends) assert.equal(response.status, 201);
        const outcomes = await Promise.all(sends.map((response) => response.json()));
        assert.ok(outcomes.some(({ status }) => status === 'accepted'));
        assert.ok(outcomes.every(({ status }) => ['accepted', 'sending'].includes(status)));
        assert.deepEqual(await (await request(smsEndpoint, { method: 'POST', cookie: mainOffice, body: notice })).json(), { status: 'accepted' });
      } else {
        for (const response of sends) assert.equal(response.status, 503);
      }
    }
    const listing = await request(endpoint, { cookie: mainOffice });
    assert.equal(listing.status, 200);
    const { items } = await listing.json();
    const [listed] = items.filter(({ id }) => id === registration.id);
    const { dmt: caseSummary, ...cardSummary } = listed;
    assert.ok(caseSummary);
    assert.deepEqual(cardSummary, cards[0]);
    assert.equal(Object.hasOwn(items[0], 'nic'), false);
  } finally {
    await Promise.all([frontDesk, mainOffice].map((cookie) => request('/staff/logout', { method: 'POST', cookie })));
  }
});
