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

test('Text.lk preserves Sinhala and Tamil Unicode in the plain text payload', async () => {
  for (const message of ['ඔබගේ ලියාපදිංචිය තහවුරු කර ඇත.', 'உங்கள் பதிவு உறுதிசெய்யப்பட்டது.']) {
    const gateway = new TextLkGateway('fixture-token','Demo',async (_url, options) => {
      assert.equal(JSON.parse(options.body).message,message);
      assert.equal(JSON.parse(options.body).type,'plain');
      return Response.json({status:'success',data:{uid:'fixture'}});
    });
    assert.equal((await gateway.send('94770000000',message)).status,'accepted');
  }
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

test('Text.lk balance check preserves numeric units and distinguishes a provider error from zero credit', async () => {
  let requests = 0;
  const gateway = new TextLkGateway('fixture-token','Demo', async (url, options) => {
    requests++;
    assert.equal(url,'https://app.text.lk/api/v3/balance');
    assert.equal(options.headers.Authorization,'Bearer fixture-token');
    return Response.json({ status:'success', data:{ remaining_balance:'100', expired_on:null } });
  });
  const results = await Promise.all([gateway.diagnostics(),gateway.diagnostics()]);
  assert.deepEqual(results[0].balance,{ state:'ready',units:100,expires:null });
  assert.equal(requests,1);
  const denied = new TextLkGateway('fixture-token','Demo', async () =>
    Response.json({ status:'error',message:'These credentials do not match our records.' }));
  assert.deepEqual((await denied.diagnostics()).balance,{ state:'authentication' });
  const offline = new TextLkGateway('fixture-token','Demo', async () => { throw new Error('Fixture network failure'); });
  assert.deepEqual((await offline.diagnostics()).balance,{ state:'connection' });
});

test('Text.lk classifies a declined send without exposing the provider message', async () => {
  const gateway = new TextLkGateway('fixture-token','Demo', async (_url,options) => options.method === 'POST'
    ? Response.json({ status:false,message:'Insufficient credit for fixture' })
    : Response.json({ status:'success',data:{ remaining_balance:0 } }));
  assert.deepEqual(await gateway.send('94770000000','Fixture'),{status:'rejected'});
  const { balance,lastFailure } = await gateway.diagnostics();
  assert.deepEqual(balance,{state:'ready',units:0,expires:null});
  assert.equal(lastFailure.issue,'recharge');
  assert.equal(lastFailure.uncertain,false);
  assert.equal(lastFailure.message,undefined);
});

test('Text.lk reports conflicting expiry with remaining credit and distinguishes permission errors', async () => {
  const gateway = new TextLkGateway('fixture-token','Demo', async (_url,options) => options.method === 'POST'
    ? Response.json({ status:false,message:'Account balance expired' }, { status:403 })
    : Response.json({ status:'success',data:{ remaining_balance:'1', expired_on:'1st Jan 20, 2:47 PM' } }));
  assert.deepEqual(await gateway.send('94770000000','Fixture'),{status:'rejected'});
  const { balance,lastFailure } = await gateway.diagnostics();
  assert.deepEqual(balance,{state:'ready',units:1,expires:'1st Jan 20, 2:47 PM',expiryConflict:true});
  assert.equal(lastFailure.issue,'recharge');
});
