const { verifiedStaffLogin } = require('./staff-otp-login.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const origin = process.env.STAFF_TEST_WEB_ORIGIN ?? 'http://localhost:3000';
const base = process.env.STAFF_TEST_API ?? 'http://localhost:3001/api/v1/staff';

function request(path, { method = 'GET', cookie, body, requestOrigin = origin } = {}) {
  return fetch(base + path, {
    method,
    headers: {
      Origin: requestOrigin,
      ...(cookie && { Cookie: cookie }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
}

test('staff API rejects missing sessions and foreign-origin mutations', async () => {
  for (const path of ['/me', '/branches', '/accounts']) {
    assert.equal((await request(path)).status, 401);
  }
  assert.equal((await request('/login', {
    method: 'POST', requestOrigin: 'https://foreign-origin.example', body: {},
  })).status, 403);
});

test('an instructor can work off shift while branch and account permissions remain enforced', async () => {
  const email = process.env.STAFF_TEST_EMAIL;
  const password = process.env.STAFF_TEST_PASSWORD;
  const branch = process.env.STAFF_TEST_BRANCH;
  assert.ok(email && password && branch, 'Set credentials and the assigned branch for a disposable one-branch instructor account');

  const kioskPassword = process.env.STAFF_TEST_KIOSK_PASSWORD;
  const kioskUsername = process.env.STAFF_TEST_KIOSK_USERNAME ?? 'attendance';
  assert.ok(kioskPassword, 'Set the test kiosk password for the instructor’s branch');
  const attendance = base.replace(/\/staff$/,'/attendance');
  const kioskLogin = await fetch(attendance+'/login', { method:'POST',
    headers:{ Origin:origin,'Content-Type':'application/json' },body:JSON.stringify({ username:kioskUsername,password:kioskPassword }) });
  assert.equal(kioskLogin.status,204);
  const kioskCookie = kioskLogin.headers.getSetCookie()[0].split(';')[0];

  const login = await request('/login', { method: 'POST', body: { email, password } });
  const cookie = await verifiedStaffLogin(login,body=>request('/login/verify',{method:'POST',body}),email);
  const credential = await request('/digital-id',{ cookie });
  assert.equal(credential.status,200);
  const { qr } = await credential.json();
  const punch = (action, auth = kioskCookie, code = qr) => fetch(attendance+'/punch',{ method:'POST',
    headers:{ Cookie:auth,Origin:origin,'Content-Type':'application/json' },body:JSON.stringify({ action,qr:code }) });
  let checkedIn = false;
  try {
    assert.equal((await request('/me',{ cookie })).status,200);
    assert.equal((await request('/branches',{ cookie })).status,200);
    assert.equal((await request('/me',{ cookie:kioskCookie })).status,401);
    assert.equal((await punch('in',cookie)).status,401);
    assert.equal((await punch('in',kioskCookie,'ruwansiri:student:'+'0'.repeat(48))).status,400);
    assert.equal((await punch('in')).status,201);
    checkedIn = true;
    const repeat = await punch('in');
    assert.equal(repeat.status,201);
    assert.equal((await repeat.json()).duplicate,true);
    const identity = await request('/me', { cookie });
    assert.equal(identity.status, 200);
    assert.equal((await identity.json()).role, 'instructor');
    for (const [path, method] of [['/accounts', 'GET'], ['/accounts', 'POST'], ['/branches', 'POST']]) {
      assert.equal((await request(path, { cookie, method })).status, 403);
    }
    const branches = await request('/branches', { cookie });
    assert.equal(branches.status, 200);
    assert.deepEqual((await branches.json()).map(({ name }) => name), [branch]);
    assert.equal((await punch('out')).status,201);
    checkedIn = false;
    assert.equal((await request('/me',{ cookie })).status,200);
    assert.equal((await request('/branches',{ cookie })).status,200);
    assert.equal((await request('/branches',{ cookie, method:'POST' })).status,403);
  } finally {
    if (checkedIn) await punch('out');
    await fetch(attendance+'/logout',{ method:'POST',headers:{ Cookie:kioskCookie,Origin:origin } });
    assert.equal((await request('/logout', { method: 'POST', cookie })).status, 204);
  }

  assert.equal((await request('/me', { cookie })).status, 401);
});
