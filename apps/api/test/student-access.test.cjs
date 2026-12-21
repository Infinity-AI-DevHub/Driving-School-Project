const assert = require('node:assert/strict');
const { test } = require('node:test');

const origin = process.env.STAFF_TEST_WEB_ORIGIN ?? 'http://localhost:3000';
const api = process.env.STUDENT_TEST_API ?? 'http://localhost:3001/api/v1';

function request(path, { method = 'GET', cookie, body, requestOrigin = origin } = {}) {
  return fetch(api + path, {
    method,
    headers: {
      Origin: requestOrigin,
      ...(cookie && { Cookie: cookie }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
}

test('student profiles require student sessions and sign-out revokes them', async () => {
  const { STUDENT_TEST_MOBILE: mobile, STUDENT_TEST_PASSWORD: password, STUDENT_TEST_REFERENCE: reference } = process.env;
  assert.ok(mobile && password && reference, 'Configure a disposable student test account.');
  assert.equal((await request('/student/me')).status, 401);
  assert.equal((await request('/student/card')).status, 401);
  assert.equal((await request('/student/login', {
    method: 'POST', body: { mobile, password }, requestOrigin: 'https://foreign-origin.example',
  })).status, 403);

  const login = await request('/student/login', { method: 'POST', body: { mobile, password } });
  assert.equal(login.status, 204);
  const cookieHeader = login.headers.get('set-cookie');
  assert.match(cookieHeader, /ruwansiri-student=.*HttpOnly; SameSite=Strict/);
  const cookie = cookieHeader.split(';')[0];
  try {
    const photo = await request('/student/profile-photo', { cookie });
    assert.equal(photo.status, 200);
    if (!(await photo.json()).captured) {
      assert.equal((await request('/student/me', { cookie })).status, 403);
      const jpeg=await require('sharp')({create:{width:320,height:320,channels:3,background:'#b0b0b0'}}).jpeg().toBuffer();
      assert.equal((await request('/student/profile-photo',{method:'POST',cookie,body:{jpeg:jpeg.toString('base64')}})).status,204);
    }
    const response = await request('/student/me', { cookie });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const profile = await response.json();
    assert.equal(profile.reference, reference);
    assert.equal(Object.hasOwn(profile, 'nic'), false);
    assert.ok(Array.isArray(profile.exams.written));
    const card = await request('/student/card', { cookie });
    assert.equal(card.status, profile.cardIssued ? 200 : 404);
    if (profile.cardIssued) assert.equal((await card.json()).reference, reference);
    assert.equal((await request('/staff/me', { cookie })).status, 401);
    assert.equal((await request('/staff/me', { cookie: cookie.replace('-student=', '-staff=') })).status, 401);
  } finally {
    assert.equal((await request('/student/logout', { method: 'POST', cookie })).status, 204);
  }
  assert.equal((await request('/student/me', { cookie })).status, 401);
});
