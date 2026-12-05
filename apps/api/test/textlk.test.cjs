const assert = require('node:assert/strict');
const { test } = require('node:test');
const { sriLankanMobile, TextLkGateway } = require('../dist/messaging/textlk');

test('Sri Lankan mobile formatting rejects landlines and multiple recipients', () => {
  for (const number of ['077 000 0000', '+94 77 000 0000', '94770000000', '0094770000000', '770000000']) {
    assert.equal(sriLankanMobile(number), '94770000000');
  }
  for (const number of ['0412222222', '0770000000,0770000001', '+15550000000', 'abc']) {
    assert.equal(sriLankanMobile(number), null);
  }
});

test('Text.lk sends the token in the Authorization header and returns the provider ID', async () => {
  const gateway = new TextLkGateway('fixture-token', 'Demo', async (url, options) => {
    assert.equal(url, 'https://app.text.lk/api/v3/sms/send');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer fixture-token');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body), {
      recipient: '94770000000', sender_id: 'Demo', type: 'plain', message: 'Fixture notice',
    });
    return Response.json({ status: 'success', data: { uid: 'fixture-id' } });
  });
  assert.deepEqual(await gateway.send('94770000000', 'Fixture notice'), { status: 'accepted', providerReference: 'fixture-id' });
});

test('Text.lk rejects definitive failures and treats ambiguous responses as unknown', async () => {
  for (const [response, status] of [
    [Response.json({ status: 'error' }, { status: 401 }), 'rejected'],
    [Response.json({ status: 'error' }), 'rejected'],
    [Response.json({}, { status: 500 }), 'unknown'],
    [Response.json({}, { status: 408 }), 'unknown'],
    [Response.json({ status: 'success' }), 'unknown'],
  ]) {
    assert.deepEqual(await new TextLkGateway('fixture-token', 'Demo', async () => response).send('94770000000', 'Fixture'), { status });
  }
  const failed = new TextLkGateway('fixture-token', 'Demo', async () => { throw new Error('Timeout'); });
  assert.deepEqual(await failed.send('94770000000', 'Fixture'), { status: 'unknown' });
});
