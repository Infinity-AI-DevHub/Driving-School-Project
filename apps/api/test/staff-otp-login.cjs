// Live HTTP integration tests use disposable staff accounts with reachable test inboxes.
const assert = require('node:assert/strict');
const { createInterface } = require('node:readline/promises');
const { createReadStream,createWriteStream } = require('node:fs');

async function verifiedStaffLogin(response, verify, email) {
  assert.equal(response.status,200);
  assert.equal(response.headers.get('set-cookie'),null);
  const {challenge}=await response.json();
  assert.ok(challenge);
  const input=createReadStream('/dev/tty');
  const output=createWriteStream('/dev/tty');
  const prompt=createInterface({input,output,terminal:true});
  let code;
  try { code=(await prompt.question('Enter the OTP received by the disposable test account '+email+': ')).trim(); }
  finally { prompt.close();input.destroy();output.end(); }
  assert.match(code,/^\d{6}$/);
  const session=await verify({challenge,code});
  assert.equal(session.status,204);
  return session.headers.get('set-cookie').split(';')[0];
}

module.exports={verifiedStaffLogin};
