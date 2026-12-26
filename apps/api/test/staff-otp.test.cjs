const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { createClient } = require('redis');
const { StaffOtp } = require('../dist/staff/otp');
const { StaffAuth } = require('../dist/staff/auth');
const { digest, hashPassword } = require('../dist/auth/credentials');
const { credentialEmail, staffOtpEmail } = require('../dist/messaging/email-templates');
const { CredentialsDelivery } = require('../dist/messaging/credentials-delivery');
const { StaffOtpDelivery } = require('../dist/messaging/staff-otp-delivery');

test('credential emails contain all required details, localized instructions and escaped credentials', () => {
  for (const medium of ['en', 'si', 'ta']) {
    const student = credentialEmail('student', medium, 'https://app.ruwansiri.com/login', 'learner@example.test', '0711234567', 'Temp<&>123');
    assert.match(student.html, new RegExp('lang="' + medium + '"'));
    for (const value of ['https://app.ruwansiri.com/login','learner@example.test','0711234567','6–128','https://ruwansiri.com','https://iinfinityai.com','Infinity AI (Pvt) Ltd']) {
      assert.ok(student.html.includes(value), value);
      assert.ok(student.text.includes(value), value);
    }
    assert.ok(student.html.includes('Temp&lt;&amp;&gt;123'));
    assert.ok(student.html.includes('cid:ruwansiri-car'));
    assert.equal((student.html.match(/<section lang=/g) || []).length, 1);
  }
  const staff = credentialEmail('staff','en','https://app.ruwansiri.com','staff@example.test','0711234567','Temporary123');
  for (const language of ['en','si','ta']) assert.ok(staff.html.includes('<section lang="' + language + '"'));
  assert.ok(staff.text.includes('staff@example.test'));
  assert.ok(staff.text.includes('six-digit OTP'));
  assert.ok(staff.text.includes('attendance'));
  const otp = staffOtpEmail('012345');
  assert.ok(otp.html.includes('012345'));
  assert.ok(otp.html.includes('https://iinfinityai.com'));
  assert.ok(otp.text.includes('https://ruwansiri.com'));
});

test('credential delivery uses both independent channels and OTP requires both providers', async () => {
  let smsBody, mailBody;
  const sms = { enabled:true, getGateway:()=>({send:async (_recipient,body)=>{smsBody=body;return {status:'accepted'};}}) };
  const mail = { enabled:true, send:async (_recipient,_subject,text,html)=>{mailBody={text,html};return 'accepted';} };
  const service = new CredentialsDelivery(sms,mail);
  assert.deepEqual(await service.student('student@example.test','94711234567','ta','Temporary123'),{smsStatus:'accepted',emailStatus:'accepted'});
  assert.ok(mailBody.html.includes('lang="ta"'));
  assert.match(smsBody, /[\u0b80-\u0bff]/);
  assert.ok(smsBody.includes('\n\nRuwansiri Driving School student login'));
  assert.ok(smsBody.includes('Temporary password: Temporary123'));
  await service.student('student@example.test','94711234567','si','Temporary123');
  assert.match(smsBody, /[\u0d80-\u0dff]/);
  assert.ok(smsBody.includes('\n\nRuwansiri Driving School student login'));
  await service.student('student@example.test','94711234567','en','Temporary123');
  assert.doesNotMatch(smsBody, /[\u0d80-\u0dff\u0b80-\u0bff]/);
  assert.ok(smsBody.includes('Temporary password: Temporary123'));
  const temporary = 'Example  A<&>!123';
  assert.deepEqual(await service.staff('staff@example.test','94711234567',temporary),{smsStatus:'accepted',emailStatus:'accepted'});
  assert.ok(smsBody.includes(`Temporary password: ${temporary}`));
  assert.ok(mailBody.text.includes(temporary));
  assert.ok(mailBody.html.includes('Example  A&lt;&amp;&gt;!123'));
  assert.ok(mailBody.html.includes('white-space:pre-wrap'));
  assert.ok(mailBody.text.includes('/login'));
  await new StaffOtpDelivery(sms,mail).send('staff@example.test','94711234567','012345');
  assert.ok(smsBody.includes('012345'));
  assert.ok(mailBody.text.includes('012345'));
  await new StaffOtpDelivery(sms,mail).send('student@example.test','94711234567','074123','reset');
  assert.match(smsBody,/password reset code: 074123/);
  assert.match(mailBody.text,/074123/);
  assert.match(mailBody.html,/Ruwansiri password reset code/);
  await assert.rejects(new StaffOtpDelivery(sms,{...mail,send:async()=> 'failed'}).send('staff@example.test','94711234567','012345'), {status:503});
});

test('staff password alone creates no session; Redis OTP is one-time with bounded attempts and temporary password gate', async () => {
  const publisher = createClient({url:process.env.REDIS_URL, socket:{connectTimeout:2000,reconnectStrategy:false}});
  publisher.on('error',()=>{});
  await publisher.connect();
  try {
    const id=randomUUID(), email=id+'@example.test', password='temporary-password';
    const account={id,email,mobile:'94711234567',passwordHash:await hashPassword(password),role:'owner',branchIds:[],mustChangePassword:true};
    let code, session, failDelivery=false;
    const repository={
      findCredential:async candidate=>candidate===email?account:undefined,
      startSession:async (_id,token)=>{session=token;return true;},
      findSession:async token=>token===session?account:null,
      passwordCredential:async token=>token===session?{id,passwordHash:account.passwordHash,pending:account.mustChangePassword}:undefined,
      changeFirstPassword:async (_id,_token,_oldHash,newHash)=>{account.passwordHash=newHash;account.mustChangePassword=false;session=undefined;}
    };
    const conn={publisher};
    const otp=new StaffOtp(conn,{send:async (_email,_mobile,value)=>{if(failDelivery)throw Error('Simulated delivery failure');code=value;}});
    const auth=new StaffAuth(repository,conn,otp);
    const ip='test-'+id;
    const challenge=await auth.signIn(email,password,ip);
    assert.equal(session,undefined);
    assert.equal(challenge.expiresIn,300);
    assert.match(code,/^\d{6}$/);
    assert.equal(challenge.resendAfter,60);
    await publisher.del('ruwansiri:staff-otp:cooldown:'+id);
    failDelivery=true;
    await assert.rejects(auth.resendSignIn(challenge.challenge,ip),/Simulated delivery failure/);
    failDelivery=false;

    await assert.rejects(auth.verifySignIn(challenge.challenge,code==='000000'?'111111':'000000',ip),{status:401});
    const results=await Promise.allSettled([auth.verifySignIn(challenge.challenge,code,ip),auth.verifySignIn(challenge.challenge,code,ip)]);
    assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
    const token=results.find(result=>result.status==='fulfilled').value;
    assert.equal(session,digest(token));
    assert.deepEqual(await auth.passwordStatus(token),{mustChangePassword:true});
    await assert.rejects(auth.getIdentity(token),{status:403});
    await assert.rejects(auth.changeFirstPassword(token,password),{status:400});
    await auth.changeFirstPassword(token,'A completely new password');
    await assert.rejects(auth.getIdentity(token),{status:401});
    await publisher.del('ruwansiri:staff-otp:cooldown:'+id);
    const second=await auth.signIn(email,'A completely new password',ip);
    const wrong=code==='000000'?'111111':'000000';
    for(let attempt=0;attempt<5;attempt++) await assert.rejects(auth.verifySignIn(second.challenge,wrong,ip),{status:401});
    await assert.rejects(auth.verifySignIn(second.challenge,code,ip),{status:401});
  } finally { await publisher.quit(); }
});

test('migration and real staff repository enforce new staff contact and password lifecycle', async () => {
  const mysql = require('mysql2/promise');
  const { readdir, readFile } = require('node:fs/promises');
  const { join } = require('node:path');
  const { StaffRepository } = require('../dist/staff/repository');
  const uri = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(uri.hostname), 'Use a local test database');
  const schema = 'staff_otp_test_' + randomUUID().replaceAll('-','');
  const admin = await mysql.createConnection(uri.toString());
  let db, created = false;
  try {
    await admin.query('CREATE DATABASE `' + schema + '` DEFAULT COLLATE utf8mb4_0900_ai_ci');
    created = true;
    uri.pathname = '/' + schema;
    db = mysql.createPool({uri:uri.toString(),multipleStatements:true});
    const migrations = join(__dirname,'../migrations');
    for (const file of (await readdir(migrations)).filter(name=>/^\d+_.*\.sql$/.test(name)).sort()) {
      await db.query(await readFile(join(migrations,file),'utf8'));
    }
    const repo = new StaffRepository({mysql:db});
    await repo.initializeOwner({email:'owner@example.test',displayName:'Owner',mobile:'94711111111',role:'owner',branchIds:[]},await hashPassword('Owner example password'));
    const owner = await repo.findCredential('owner@example.test');
    const staff = await repo.createStaff({email:'new@example.test',displayName:'New owner',mobile:'94722222222',role:'owner',branchIds:[]},await hashPassword('Temporary example password'),owner.id);
    const credential = await repo.findCredential(staff.email);
    assert.equal(credential.mobile,'94722222222');
    assert.equal(await repo.startSession(staff.id,'a'.repeat(64),3600,staff.email,credential.passwordHash,'94733333333'),false);
    assert.equal(await repo.startSession(staff.id,'b'.repeat(64),3600,staff.email,credential.passwordHash,'94722222222'),true);
    const identity = await repo.findSession('b'.repeat(64));
    assert.equal(Boolean(identity.mustChangePassword),true);
    await repo.changeFirstPassword(staff.id,'b'.repeat(64),credential.passwordHash,await hashPassword('New secure example password'));
    assert.equal(await repo.findSession('b'.repeat(64)),null);
    assert.equal(Boolean((await repo.listStaff()).find(item=>item.id===staff.id).mustChangePassword),false);
    await db.execute('UPDATE staff_accounts SET mobile=NULL WHERE id=?',[owner.id]);
    await repo.bootstrapMobile(owner.email,'94711111111');
    assert.equal((await repo.findCredential(owner.email)).mobile,'94711111111');
    // Run the actual HTTP controllers against the disposable schema, with delivery intercepted.
    const { config } = require('../dist/infrastructure/config');
    const { NestFactory } = require('@nestjs/core');
    const { PasswordRecoveryModule } = require('../dist/auth/password-recovery');
    const { StaffModule } = require('../dist/staff/staff.module');
    const { RegistrationModule } = require('../dist/registration/registration.module');
    const { FinanceModule } = require('../dist/finance/finance.module');
    const { FleetModule } = require('../dist/fleet/fleet.module');
    const { StudentModule } = require('../dist/student/student.module');
    const { OwnerIdentityController } = require('../dist/auth/owner-identity.controller');
    const { InfrastructureModule } = require('../dist/infrastructure/infrastructure.module');
    const { Connections } = require('../dist/infrastructure/connections');
    const originalUrl=config.DATABASE_URL;
    const originalGps=config.WEGAGPS_ENABLED;
    const originalSms=config.SMS_PROVIDER;
    const originalSmtpPassword=config.STAFF_OTP_SMTP_PASSWORD;
    config.DATABASE_URL=uri.toString();
    config.SMS_PROVIDER='disabled';
    config.WEGAGPS_ENABLED='false';
    config.STAFF_OTP_SMTP_PASSWORD=undefined;
    let app;
    try {
      app=await NestFactory.create({module:class StaffTestModule{},imports:[InfrastructureModule,StaffModule,RegistrationModule,FleetModule,StudentModule,PasswordRecoveryModule,FinanceModule],controllers:[OwnerIdentityController]},{logger:['error'],abortOnError:false});
      const connection=app.get(Connections);
      await connection.connectRedis();
      let deliveredCode;
      app.select(StaffModule).get(StaffOtpDelivery,{strict:true}).send=async (_email,_mobile,code)=>{deliveredCode=code;};
      let invitation;
      app.select(StaffModule).get(CredentialsDelivery,{strict:true}).staff=async (email,mobile,password)=>{invitation={email,mobile,password};return {smsStatus:'accepted',emailStatus:'accepted'};};
      await app.listen(0,'127.0.0.1');
      const url=await app.getUrl();
      const request=(path,body,cookie)=>fetch(url+'/staff/'+path,{
        method:body?'POST':'GET',
        headers:{Origin:config.WEB_ORIGIN,'Content-Type':'application/json',...(cookie&&{Cookie:cookie})},
        ...(body&&{body:JSON.stringify(body)})
      });
      const login=await request('login',{email:staff.email,password:'New secure example password'});
      assert.equal(login.status,200);
      assert.equal(login.headers.get('set-cookie'),null);
      const {challenge}=await login.json();
      assert.equal((await request('me')).status,401);
      const oldCode = deliveredCode;
      assert.equal((await request('login/resend',{challenge})).status,429);
      await connection.publisher.del('ruwansiri:staff-otp:cooldown:'+staff.id);
      await connection.publisher.hSet('ruwansiri:staff-otp:challenge:'+digest(challenge),'codeExpiresAt',String(Math.floor(Date.now()/1000)-1));
      assert.equal((await request('login/verify',{challenge,code:oldCode})).status,401);
      const resent=await request('login/resend',{challenge});
      assert.equal(resent.status,200);
      assert.equal(resent.headers.get('set-cookie'),null);
      const next=await resent.json();
      assert.notEqual(next.challenge,challenge);
      assert.equal(next.resendAfter,60);
      assert.equal((await request('login/verify',{challenge,code:oldCode})).status,401);
      assert.equal((await request('login/resend',{challenge})).status,401);
      const verified=await request('login/verify',{challenge:next.challenge,code:deliveredCode});
      assert.equal(verified.status,204);
      const cookie=verified.headers.get('set-cookie').split(';')[0];
      assert.equal((await request('me',null,cookie)).status,403);
      assert.equal((await request('profile-photo',null,cookie)).status,200);
      const jpeg=await require('sharp')({create:{width:320,height:320,channels:3,background:'#b0b0b0'}}).jpeg().toBuffer();
      assert.equal((await request('profile-photo',{jpeg:jpeg.toString('base64')},cookie)).status,204);
      assert.equal((await request('me',null,cookie)).status,200);
      const branch = await repo.createBranch('Assigned branch', owner.id);
      const otherBranch = await repo.createBranch('Other branch', owner.id);
      await db.execute(`INSERT INTO learner_registrations (branch_id,request_id,request_hash,registered_on,full_name,vehicle_classes,application,created_by,created_at) VALUES (?,?,?,DATE_SUB(UTC_DATE(),INTERVAL 120 DAY),'Older learner','B','{}',?,UTC_TIMESTAMP())`,[branch.id,randomUUID(),'b'.repeat(64),owner.id]);

      const attendanceRequest = (path, body, auth) => fetch(url+'/attendance/'+path,{
        method:'POST',headers:{Origin:config.WEB_ORIGIN,'Content-Type':'application/json',...(auth&&{Cookie:auth})},body:JSON.stringify(body)
      });
      const kiosk = {username:'attendance-test', branchId:branch.id};
      assert.equal((await attendanceRequest('devices',{...kiosk,password:'Ab123'},cookie)).status,400);
      assert.equal((await attendanceRequest('devices',{...kiosk,password:'K!2345'},cookie)).status,201);
      const kioskLogin = await attendanceRequest('login',{username:kiosk.username,password:'K!2345'});
      assert.equal(kioskLogin.status,204);
      await attendanceRequest('logout',{},kioskLogin.headers.get('set-cookie').split(';')[0]);

      for (const [index, role] of ['front_desk', 'main_office', 'instructor'].entries()) {
        const password = role === 'instructor' ? 'A!2345' : 'Staff  example<&>!123';
        const email = `${role}@example.test`;
        const input = {email:email.toUpperCase(), displayName:role, mobile:`9473333333${index}`, role, branchIds:[branch.id], ...(role==='instructor' && {classCodes:['B1']})};
        assert.equal((await request('accounts',{...input,password:` ${password}`},cookie)).status,400);
        assert.equal((await request('accounts',{...input,password:'Ab123'},cookie)).status,400);
        if (role === 'main_office') assert.equal((await request('accounts',{...input,branchIds:[branch.id,otherBranch.id],password},cookie)).status,400);
        const created = await request('accounts',{...input,password},cookie);
        assert.equal(created.status,201);
        const account = await created.json();
        if (role === 'instructor') {
          assert.deepEqual(account.classCodes,['B1']);
          const editPath = `accounts/${account.id}`;
          assert.equal((await request(editPath,{...input,classCodes:['unknown']},cookie)).status,400);
          assert.equal((await request(editPath,{...input,classCodes:['A','B1']},cookie)).status,201);
          const list = await (await request('accounts',null,cookie)).json();
          assert.deepEqual(list.find(item=>item.id===account.id).classCodes,['A','B1']);
        }
        assert.equal(account.mustChangePassword,true);
        assert.deepEqual(invitation,{email,mobile:input.mobile,password});
        assert.equal((await request('login',{email,password:'incorrect-password'})).status,401);
        const signIn = await request('login', {email:input.email,password:invitation.password});
        assert.equal(signIn.status,200);
        assert.equal(signIn.headers.get('set-cookie'),null);
        const {challenge:staffChallenge} = await signIn.json();
        const verify = await request('login/verify', {challenge:staffChallenge,code:deliveredCode});
        assert.equal(verify.status,204);
        const pendingCookie = verify.headers.get('set-cookie').split(';')[0];
        assert.deepEqual(await (await request('password-status',null,pendingCookie)).json(),{mustChangePassword:true});
        assert.equal((await request('me',null,pendingCookie)).status,403);
        const newPassword = 'New!'+String(index).padStart(2,'0');
        assert.equal((await request('first-password',{password:'Ab123'},pendingCookie)).status,400);
        assert.equal((await request('first-password',{password:newPassword},pendingCookie)).status,204);
        assert.equal((await request('me',null,pendingCookie)).status,401);
        assert.equal((await request('login',{email,password})).status,401);
        await connection.publisher.del('ruwansiri:staff-otp:cooldown:'+account.id);
        const nextLogin = await request('login',{email,password:newPassword});
        assert.equal(nextLogin.status,200);
        const nextChallenge = await nextLogin.json();
        const nextVerify = await request('login/verify',{challenge:nextChallenge.challenge,code:deliveredCode});
        assert.equal(nextVerify.status,204);
        const staffCookie = nextVerify.headers.get('set-cookie').split(';')[0];
        assert.equal((await request('me',null,staffCookie)).status,403);
        assert.equal((await request('profile-photo',{jpeg:jpeg.toString('base64')},staffCookie)).status,204);
        const identity = await request('me',null,staffCookie);
        assert.equal(identity.status,200);
        assert.equal((await identity.json()).role,role);
        const branches = await request('branches',null,staffCookie);
        assert.equal(branches.status,200);
        assert.deepEqual((await branches.json()).map(item=>item.id),[branch.id]);
        assert.equal((await request('accounts',null,staffCookie)).status,403);
        if (role === 'instructor') {
          const instructorOverview=await (await request('overview',null,staffCookie)).json();
          assert.equal(Number(instructorOverview.summary.totalLearners),0);
          assert.equal(Number(instructorOverview.summary.writtenScheduled),0);
        }
        const attendance = await fetch(url+'/attendance/status',{headers:{Cookie:staffCookie}});
        assert.equal(attendance.status,200);
        assert.deepEqual(await attendance.json(),{working:false});
        if (role === 'main_office') {
          const call = (path, body, auth=staffCookie) => fetch(url+path, {
            method:body===undefined?'GET':'POST', headers:{Origin:config.WEB_ORIGIN,'Content-Type':'application/json',Cookie:auth},
            ...(body!==undefined&&{body:JSON.stringify(body)})
          });
          const desk = `/branches/${branch.id}/front-desk`;
          const outside = `/branches/${otherBranch.id}/front-desk`;
          const enquiry = {id:randomUUID(),fullName:'Test learner',mobile:'0700000000',channel:'Walk-in',notes:''};
          assert.equal((await call(`${desk}/enquiries`,enquiry)).status,204);
          assert.equal((await call(`${outside}/enquiries`,{...enquiry,id:randomUUID()})).status,204);
          assert.equal((await call(`${desk}/cashier/learners`)).status,200);
          assert.equal((await call(`${outside}/cashier/learners`)).status,200);
          assert.equal((await call('/pricing?branch='+otherBranch.id)).status,200);
          const allStudentBranches=await (await request('student-branches',null,staffCookie)).json();
          assert.deepEqual(new Set(allStudentBranches.map(item=>item.id)),new Set([branch.id,otherBranch.id]));
          const [learner] = await db.execute(`INSERT INTO learner_registrations (branch_id,request_id,request_hash,registered_on,full_name,vehicle_classes,application,created_by,created_at) VALUES (?,?,?,UTC_DATE(),'Test learner','B',?,?,UTC_TIMESTAMP())`,
            [otherBranch.id,randomUUID(),'a'.repeat(64),JSON.stringify({pricing:{label:'Fixture',total:10000},personalPhone:'0700000000',theoryMedium:'en'}),account.id]);
          const registrationId = String(learner.insertId);
          const registration = `/branches/${otherBranch.id}/registrations/${registrationId}`;
          const directory=await call('/branches/all/registrations');
          assert.equal(directory.status,200);
          assert.ok((await directory.json()).items.some(item=>item.id===registrationId&&item.branchId===otherBranch.id&&item.progressStage===1));
          assert.equal((await call(`${registration}/card`,{})).status,201);
          assert.equal((await call(`${registration}/dmt`)).status,200);
          const examDate=new Date(Date.now()+86400000+19800000).toISOString().slice(0,10);
          assert.equal((await call(`${registration}/dmt`,{revision:0,notifyStudent:false,details:{reference:'DMT-FIXTURE',permitReceivedOn:null,retestOn:null,written:[{date:examDate,result:'Scheduled'}],practical:[]}})).status,201);
          assert.equal((await call(`${outside}/learners/${registrationId}/payments`,{id:randomUUID(),kind:'Deposit',method:'Cash',amount:'500',cashReceived:'500',reference:''})).status,201);
          assert.equal((await call(`${outside}/learners/${registrationId}/student-account`,{password:'S!2345'})).status,200);
          const readDirectory=await call('/staff/students?branch='+otherBranch.id);
          assert.equal(readDirectory.status,200);
          assert.ok((await readDirectory.json()).items.some(item=>item.id===registrationId));
          const changeResponse=await call(`/staff/students/${registrationId}`,{fullName:'Updated learner',initialsName:'T. Learner',email:'learner@example.test',mobile:'0700000000'});
          assert.equal(changeResponse.status,201);
          assert.equal((await changeResponse.json()).status,'pending');
          assert.equal((await (await call(registration+'/details')).json()).fullName,'Test learner');
          const approvalEndpoint=`/branches/${otherBranch.id}/registrations/change-requests`;
          assert.equal((await call(approvalEndpoint)).status,403);
          const requests=await (await call(approvalEndpoint,undefined,cookie)).json();
          assert.equal(requests.length,1);
          assert.equal((await call(approvalEndpoint+'/'+requests[0].id,{approve:true})).status,403);
          assert.equal((await call(approvalEndpoint+'/'+requests[0].id,{approve:true},cookie)).status,201);
          assert.equal((await (await call(registration+'/details')).json()).fullName,'Updated learner');
          const rejected=await call(registration+'/details',{occupation:'Driver'});
          assert.equal((await rejected.json()).status,'pending');
          const rejectedRequests=await (await call(approvalEndpoint,undefined,cookie)).json();
          assert.equal(rejectedRequests.length,1);
          assert.equal((await call(approvalEndpoint+'/'+rejectedRequests[0].id,{approve:false},cookie)).status,201);
          assert.equal((await (await call(registration+'/details')).json()).application.occupation,undefined);
          assert.equal((await call(approvalEndpoint+'/'+rejectedRequests[0].id,{approve:true},cookie)).status,409);
          const overview=await call('/staff/overview?branch='+otherBranch.id);
          assert.equal(overview.status,200);
          const crossBranchOverview=await overview.json();
          assert.ok(crossBranchOverview.activity.some(row=>row.branch===otherBranch.id && row.metric==='registrations'));
          assert.equal(Number(crossBranchOverview.summary.totalLearners),1);
          assert.equal(Number(crossBranchOverview.summary.writtenScheduled),1);
          const allMainOverview=await (await call('/staff/overview')).json();
          assert.equal(Number(allMainOverview.summary.totalLearners),2);
          assert.equal(allMainOverview.activity.filter(row=>row.metric==='registrations').reduce((sum,row)=>sum+Number(row.count),0),2);
          const recentMainOverview=await (await call('/staff/overview?days=30')).json();
          assert.equal(recentMainOverview.activity.filter(row=>row.metric==='registrations').reduce((sum,row)=>sum+Number(row.count),0),1);
          assert.equal(recentMainOverview.activity.filter(row=>row.metric==='recorded').reduce((sum,row)=>sum+Number(row.count),0),2);
          const studentLogin = await call('/student/login',{mobile:'0700000000',password:'S!2345'});
          assert.equal(studentLogin.status,204);
          const temporaryStudentCookie=studentLogin.headers.get('set-cookie').split(';')[0];
          assert.equal((await call('/student/first-password',{password:'S!6789'},temporaryStudentCookie)).status,204);
          const studentNext=await call('/student/login',{mobile:'0700000000',password:'S!6789'});
          assert.equal(studentNext.status,204);
          const studentCookie=studentNext.headers.get('set-cookie').split(';')[0];
          assert.equal((await call('/student/me',undefined,studentCookie)).status,403);
          assert.deepEqual(await (await call('/student/profile-photo',undefined,studentCookie)).json(),{captured:false});
          assert.equal((await call('/student/profile-photo',{jpeg:jpeg.toString('base64')},studentCookie)).status,204);
          const studentProfileResponse=await call('/student/me',undefined,studentCookie);
          assert.equal(studentProfileResponse.status,200);
          const studentProfile=await studentProfileResponse.json();
          assert.deepEqual(studentProfile.payments,{total:1000000,paid:50000,balance:950000});
          for(const reportResponse of [await call('/student/report.pdf',undefined,studentCookie),await call(registration+'/report.pdf')]){
            assert.equal(reportResponse.status,200);
            assert.match(reportResponse.headers.get('content-type'),/application\/pdf/);
            assert.equal(Buffer.from(await reportResponse.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
          }
          const cardResponse=await call(registration+'/card');
          assert.deepEqual((await cardResponse.json()).payments,[50000]);
          assert.equal(studentProfile.licenceIssuedOn,null);
          assert.equal(studentProfile.learning.mode,'study');
          assert.equal(studentProfile.exams.written[0].result,'Scheduled');
          assert.equal((await call('/student/training',undefined,studentCookie)).status,403);
          const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
          const baseExam={reference:'DMT-FIXTURE',permitReceivedOn:null,retestOn:null,practical:[]};
          assert.equal((await call(registration+'/dmt',{revision:1,details:{...baseExam,written:[],permitNumber:'PREMATURE'}})).status,400);
          assert.equal((await call(registration+'/dmt',{revision:1,details:{...baseExam,written:[],certificateNumber:'PREMATURE'}})).status,400);
          await db.execute("UPDATE learner_registrations SET vehicle_classes='D + CE' WHERE id=?",[registrationId]);
          const received=await call(registration+'/dmt',{revision:1,details:{...baseExam,permitNumber:'LP-123',permitReceivedOn:today,
            mtNumber:'MT-123',mtReceivedOn:today,dsrNumber:'DSR-123',dsrReceivedOn:today,busCertificateNumber:'BUS-1',busCertificateReceivedOn:today,
            primeMoverCertificateNumber:'CE-1',primeMoverCertificateReceivedOn:today,retestOn:examDate,
            written:[{date:today,result:'Passed',marks:38}],practical:[{date:today,result:'Failed',reason:'Reversing assessment'},{date:examDate,result:'Scheduled'}]}});
          assert.equal(received.status,201);
          const savedDocuments=(await received.json()).details;
          assert.equal(savedDocuments.busCertificateNumber,'BUS-1');
          assert.equal(savedDocuments.dsrNumber,'DSR-123');
          await db.execute('UPDATE learner_registrations SET full_name=? WHERE id=?',['සිසු නම / மாணவர்',registrationId]);
          const unicodeReport=await call('/student/report.pdf',undefined,studentCookie);
          assert.equal(unicodeReport.status,200);
          assert.equal(Buffer.from(await unicodeReport.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
          await db.execute('UPDATE learner_registrations SET full_name=? WHERE id=?',['Updated learner',registrationId]);
          assert.equal(savedDocuments.primeMoverCertificateNumber,'CE-1');
          for(const key of ['permitReceivedOn','mtReceivedOn','dsrReceivedOn','busCertificateReceivedOn','primeMoverCertificateReceivedOn'])assert.equal(savedDocuments[key],today);
          await db.execute("UPDATE learner_registrations SET vehicle_classes='B' WHERE id=?",[registrationId]);
          const passedProfile=await (await call('/student/me',undefined,studentCookie)).json();
          assert.equal(passedProfile.learning.mode,'passed');
          assert.equal((await (await call('/branches/all/registrations')).json()).items.find(item=>item.id===registrationId).progressStage,2);
          assert.equal(passedProfile.exams.written[0].marks,38);
          assert.equal((await (await call(registration+'/card')).json()).dmt.permitNumber,'LP-123');
          assert.equal(passedProfile.exams.practical[0].reason,'Reversing assessment');
          assert.equal(passedProfile.exams.retestOn,examDate);
          assert.equal((await call(registration+'/dmt',{revision:2,details:{...baseExam,written:[{date:today,result:'Failed',reason:'Retest required'},{date:examDate,result:'Scheduled'}]}})).status,201);
          const correctedProfile=await (await call('/student/me',undefined,studentCookie)).json();
          assert.equal(correctedProfile.learning.mode,'study');
          assert.equal(correctedProfile.exams.written[0].reason,'Retest required');
          assert.equal((await call('/student/training',undefined,studentCookie)).status,403);
          assert.equal((await call(registration+'/delete',{},cookie)).status,409);
          const previousStudentId=await (await call('/student/digital-id',undefined,studentCookie)).json();
          const studentRecapture=`/identity/owner/student/${registrationId}/recapture`;
          assert.equal((await call(`/identity/owner/student/${registrationId}`)).status,200);
          assert.equal((await call(studentRecapture,{})).status,204);
          const blocked=await call('/student/me',undefined,studentCookie);
          assert.equal(blocked.status,403);
          assert.equal((await blocked.json()).code,'PROFILE_PHOTO_REQUIRED');
          assert.equal((await call('/student/learning',undefined,studentCookie)).status,403);
          assert.equal((await call('/student/digital-id',undefined,studentCookie)).status,403);
          assert.deepEqual(await (await call('/student/profile-photo',undefined,studentCookie)).json(),{captured:false});
          assert.equal((await call('/student/profile-photo',{jpeg:'aGVsbG8='},studentCookie)).status,400);
          assert.equal((await call('/student/me',undefined,studentCookie)).status,403);
          const newJpeg=await require('sharp')({create:{width:320,height:320,channels:3,background:'#323232'}}).jpeg().toBuffer();
          assert.equal((await call('/student/profile-photo',{jpeg:newJpeg.toString('base64')},studentCookie)).status,204);
          assert.equal((await call('/student/me',undefined,studentCookie)).status,200);
          const refreshedStudentId=await (await call('/student/digital-id',undefined,studentCookie)).json();
          assert.notEqual(refreshedStudentId.portrait,previousStudentId.portrait);
          assert.equal(refreshedStudentId.qr,previousStudentId.qr);
          assert.equal((await call('/student/logout',{},studentCookie)).status,204);

          const [unused]=await db.execute(`INSERT INTO learner_registrations (branch_id,request_id,request_hash,registered_on,full_name,vehicle_classes,application,created_by,created_at) VALUES (?,?,?,UTC_DATE(),'Unused learner','B','{}',?,UTC_TIMESTAMP())`,[otherBranch.id,randomUUID(),'c'.repeat(64),account.id]);
          const unusedPath=`/branches/${otherBranch.id}/registrations/${unused.insertId}`;
          assert.equal((await call(unusedPath+'/details')).status,200);
          assert.equal((await call(unusedPath+'/delete',{})).status,403);
          assert.equal((await call(unusedPath+'/delete',{},cookie)).status,201);
          assert.equal((await call(unusedPath+'/details')).status,404);
          const vehicle = {id:randomUUID(),plate:'TEST-MAIN-OFFICE',make:'Fixture',model:'Training',vehicleClass:'B',fuelType:'Petrol',startingOdometer:100};
          const fleet = `/branches/${branch.id}/fleet`;
          assert.equal((await call(fleet,vehicle)).status,403);
          assert.equal((await call(fleet,vehicle,cookie)).status,201);
          const ownerOverview=await (await call('/staff/overview',undefined,cookie)).json();
          assert.equal(Number(ownerOverview.summary.totalLearners),2);
          assert.equal(ownerOverview.storage.limitBytes,50_000_000_000);
          assert.equal(Number(ownerOverview.summary.vehicles),1);
          assert.equal(Number(ownerOverview.summary.writtenScheduled),1);

          const job = {id:randomUUID(),kind:'Repair',description:'Test repair',dueDate:'2026-12-21'};
          assert.equal((await call(`${fleet}/${vehicle.id}/maintenance`,job)).status,201);
          const fuelExpense={id:randomUUID(),filledOn:'2026-12-21',odometer:110,litres:'2',totalCost:'500'};
          assert.equal((await call(`${fleet}/${vehicle.id}/fuel`,fuelExpense)).status,400);
          assert.equal((await call(`${fleet}/${vehicle.id}/fuel`,{...fuelExpense,receipt:jpeg.toString('base64')})).status,201);
          assert.equal((await fetch(url+'/staff/finance/receipts/fuel/'+fuelExpense.id,{headers:{Cookie:cookie}})).status,200);
          assert.equal((await call(`/branches/${otherBranch.id}/fleet/${vehicle.id}/maintenance`,{...job,id:randomUUID()})).status,403);
          const previousStaffId=await (await request('digital-id',null,staffCookie)).json();
          const staffRecapture=`/identity/owner/staff/${account.id}/recapture`;
          assert.equal((await call(staffRecapture,{})).status,403);
          assert.equal((await fetch(url+staffRecapture,{method:'POST',headers:{Origin:'https://foreign.example',Cookie:cookie}})).status,403);
          assert.equal((await call(staffRecapture,{},cookie)).status,204);
          const staffBlocked=await request('me',null,staffCookie);
          assert.equal(staffBlocked.status,403);
          assert.equal((await staffBlocked.json()).code,'PROFILE_PHOTO_REQUIRED');
          assert.equal((await request('branches',null,staffCookie)).status,403);
          assert.equal((await call(`${desk}/cashier/learners`)).status,403);
          assert.deepEqual(await (await request('profile-photo',null,staffCookie)).json(),{captured:false});
          assert.equal((await request('profile-photo',{jpeg:newJpeg.toString('base64')},staffCookie)).status,204);
          assert.equal((await request('me',null,staffCookie)).status,200);
          const refreshedStaffId=await (await request('digital-id',null,staffCookie)).json();
          assert.notEqual(refreshedStaffId.portrait,previousStaffId.portrait);
          assert.equal(refreshedStaffId.qr,previousStaffId.qr);
          const [audits]=await db.execute('SELECT action,target_id FROM staff_audit WHERE action LIKE ?', ['digital_id.%.recapture_requested']);
          assert.equal(audits.length,2);

        }
        if (role === 'front_desk') {
          const deskOverview=await (await request('overview',null,staffCookie)).json();
          assert.equal(Number(deskOverview.summary.totalLearners),1);
          assert.equal(deskOverview.activity.filter(row=>row.metric==='registrations').reduce((sum,row)=>sum+Number(row.count),0),1);
          assert.ok(deskOverview.days >= 120);
          assert.ok(deskOverview.activity.every(row=>row.branch===branch.id));
          const recentDeskOverview=await (await request('overview?days=30',null,staffCookie)).json();
          assert.equal(recentDeskOverview.activity.filter(row=>row.metric==='registrations').length,0);
          assert.equal(recentDeskOverview.activity.filter(row=>row.metric==='recorded').reduce((sum,row)=>sum+Number(row.count),0),1);
          assert.deepEqual((await (await request('student-branches',null,staffCookie)).json()).map(item=>item.id),[branch.id]);
          assert.equal((await fetch(`${url}/branches/${otherBranch.id}/front-desk/cashier/learners`,{headers:{Cookie:staffCookie}})).status,403);
          assert.equal((await request('students',null,staffCookie)).status,403);
          const accountId=randomUUID(),outsideAccount=randomUUID();
          for(const [accountIdForInsert,branchId] of [[accountId,branch.id],[outsideAccount,otherBranch.id]]) {
            await db.execute("INSERT INTO finance_accounts (id,name,kind,branch_id,opened_on,opening_cents,created_by) VALUES (?,?,'cash',?,'2026-01-01',0,?)",
              [accountIdForInsert,accountIdForInsert,branchId,owner.id]);
          }
          const expensePath=branchId=>url+'/staff/finance/branch-expenses/'+branchId;
          const expenseHeaders={Cookie:staffCookie,Origin:config.WEB_ORIGIN,'Content-Type':'application/json'};
          const expenseRequest=(branchId,body)=>fetch(expensePath(branchId),{method:'POST',headers:expenseHeaders,body:JSON.stringify(body)});
          const expense={id:randomUUID(),date:'2026-01-02',category:'office',account:accountId,amount:1250,description:'Paper',
            reference:'Fixture receipt',counterparty:'',vehicle:null};
          assert.equal((await fetch(expensePath(otherBranch.id),{headers:expenseHeaders})).status,403);
          assert.equal((await fetch(url+'/staff/finance/ledger?from=2026-01-01&to=2026-01-03',{headers:expenseHeaders})).status,403);
          assert.equal((await expenseRequest(branch.id,expense)).status,400);
          assert.equal((await expenseRequest(otherBranch.id,{...expense,receipt:jpeg.toString('base64')})).status,403);
          assert.equal((await expenseRequest(branch.id,{...expense,account:outsideAccount,receipt:jpeg.toString('base64')})).status,400);
          assert.equal((await expenseRequest(branch.id,{...expense,receipt:'invalid'})).status,400);
          assert.equal((await expenseRequest(branch.id,{...expense,receipt:jpeg.toString('base64')})).status,204);
          assert.equal((await expenseRequest(branch.id,{...expense,receipt:jpeg.toString('base64')})).status,204);
          const image=await fetch(url+'/staff/finance/receipts/manual/'+expense.id,{headers:{Cookie:cookie}});
          assert.equal(image.status,200);
          assert.ok((await image.json()).jpeg);
          assert.equal((await fetch(url+'/staff/finance/receipts/manual/'+expense.id,{headers:expenseHeaders})).status,403);
          const ledger=await fetch(url+'/staff/finance/ledger?from=2026-01-01&to=2026-01-03',{headers:{Cookie:cookie}});
          assert.equal(ledger.status,200);
          assert.ok((await ledger.json()).items.some(item=>item.id===expense.id && item.hasReceipt));
          const resetPassword = 'R!2345';
          const resetPath = `accounts/${account.id}/temporary-password`;
          assert.equal((await request(resetPath,{password:resetPassword},staffCookie)).status,403);
          const updatedEmail = 'updated-front-desk@example.test';
          const updatedMobile = '94744444444';
          const edit = await request(`accounts/${account.id}`,{...input,email:updatedEmail,mobile:updatedMobile,displayName:'Updated staff name'},cookie);
          assert.equal(edit.status,201);
          const edited = await edit.json();
          assert.equal(edited.email,updatedEmail);
          assert.equal(edited.mobile,updatedMobile);
          assert.equal(edited.displayName,'Updated staff name');
          assert.equal((await request('me',null,staffCookie)).status,401);
          await connection.publisher.del('ruwansiri:staff-otp:cooldown:'+account.id);
          const activeLogin = await request('login',{email:updatedEmail,password:newPassword});
          assert.equal(activeLogin.status,200);
          const activeChallenge = await activeLogin.json();
          const activeVerify = await request('login/verify',{challenge:activeChallenge.challenge,code:deliveredCode});
          assert.equal(activeVerify.status,204);
          const activeCookie = activeVerify.headers.get('set-cookie').split(';')[0];
          assert.equal((await request('me',null,activeCookie)).status,200);
          assert.equal((await request(resetPath,{password:'Ab123'},cookie)).status,400);
          const reset = await request(resetPath,{password:resetPassword},cookie);
          assert.equal(reset.status,201);
          assert.deepEqual(await reset.json(),{smsStatus:'accepted',emailStatus:'accepted'});
          assert.deepEqual(invitation,{email:updatedEmail,mobile:updatedMobile,password:resetPassword});
          assert.equal((await request('me',null,activeCookie)).status,401);
          assert.equal((await request('login',{email:updatedEmail,password:newPassword})).status,401);
          await connection.publisher.del('ruwansiri:staff-otp:cooldown:'+account.id);
          await connection.publisher.del('ruwansiri:staff-otp:rate:'+account.id);
          const resetLogin = await request('login',{email:updatedEmail,password:resetPassword});
          assert.equal(resetLogin.status,200);
          const resetChallenge = await resetLogin.json();
          const resetVerify = await request('login/verify',{challenge:resetChallenge.challenge,code:deliveredCode});
          assert.equal(resetVerify.status,204);
          const resetCookie = resetVerify.headers.get('set-cookie').split(';')[0];
          assert.deepEqual(await (await request('password-status',null,resetCookie)).json(),{mustChangePassword:true});
          assert.equal((await request('me',null,resetCookie)).status,403);
          assert.equal((await request('first-password',{password:'F!2345'},resetCookie)).status,204);
        } else {
          assert.equal((await request('logout',{},staffCookie)).status,204);
        }
      }
      const [placementFixture]=await db.execute(`INSERT INTO learner_registrations (branch_id,request_id,request_hash,registered_on,full_name,vehicle_classes,application,created_by,created_at)
        VALUES (?,?,?,UTC_DATE(),'Placement test','A','{}',?,UTC_TIMESTAMP())`,[branch.id,randomUUID(),'f'.repeat(64),owner.id]);
      const placementId=String(placementFixture.insertId);
      const route=(branchId,suffix)=>url+`/branches/${branchId}/registrations/${suffix}`;
      const placementRequest=(branchId,suffix,body)=>fetch(route(branchId,suffix),{method:'POST',
        headers:{Cookie:cookie,Origin:config.WEB_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify(body)});
      const {RegistrationChanges}=require('../dist/registration/record-changes');
      const changeService=app.select(StaffModule).get(RegistrationChanges,{strict:true});
      await assert.rejects(changeService.submit({id:owner.id,role:'front_desk',branchIds:[branch.id]},placementId,{branchId:otherBranch.id},branch.id),{status:403});
      const pending=await changeService.submit({id:owner.id,role:'main_office',branchIds:[branch.id]},placementId,
        {branchId:otherBranch.id,vehicleClasses:['B1']},branch.id);
      assert.equal(pending.status,'pending');
      assert.equal((await fetch(route(branch.id,placementId+'/details'),{headers:{Cookie:cookie}})).status,200);
      assert.equal((await placementRequest(branch.id,'change-requests/'+pending.id,{approve:true})).status,201);
      assert.equal((await fetch(route(branch.id,placementId+'/details'),{headers:{Cookie:cookie}})).status,404);
      const updated=await (await fetch(route(otherBranch.id,placementId+'/details'),{headers:{Cookie:cookie}})).json();
      assert.equal(updated.vehicleClasses,'B1');
      assert.equal(updated.branchId,otherBranch.id);
      assert.equal((await placementRequest(otherBranch.id,placementId+'/details',{trainingPackage:{id:'a-2',revision:1,discountRequested:false}})).status,201);
      const priced=await (await fetch(route(otherBranch.id,placementId+'/details'),{headers:{Cookie:cookie}})).json();
      assert.equal(priced.vehicleClasses,'A');
      assert.equal(priced.application.pricing.packageId,'a-2');
      assert.equal((await placementRequest(otherBranch.id,placementId+'/details',{vehicleClasses:['B1']})).status,400);
      const recoveryDelivery = app.select(PasswordRecoveryModule).get(StaffOtpDelivery,{strict:true});
      Object.defineProperty(recoveryDelivery,'enabled',{value:true});
      let recoveryMessage;
      recoveryDelivery.send=async (email,mobile,code,purpose)=>{recoveryMessage={email,mobile,code,purpose};};
      const recover = (path,body)=>fetch(url+'/password-recovery/'+path,{
        method:'POST',headers:{Origin:config.WEB_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify(body),
      });
      const requestCode = async (input) => {
        const response = await recover('request',input);
        assert.equal(response.status,200);
        assert.equal(response.headers.get('set-cookie'),null);
        return response.json();
      };
      const studentId = String((await db.query("SELECT id FROM learner_registrations WHERE full_name='Older learner'"))[0][0].id);
      const details = {audience:'student',email:'recovery@example.test',mobile:'0771234567',nic:'971234567V',reference:'RS-'+studentId.padStart(6,'0')};
      await db.execute("UPDATE learner_registrations SET application=JSON_SET(application,'$.email',?,'$.nic',?) WHERE id=?",[details.email,details.nic,studentId]);
      await db.execute('INSERT INTO student_accounts (registration_id,mobile,password_hash,created_at) VALUES (?,?,?,UTC_TIMESTAMP())',
        [studentId,'94771234567',await hashPassword('student-old-password')]);
      for (const mismatch of [{email:'wrong@example.test'},{mobile:'0770000000'},{nic:'001234567V'},{reference:'RS-999999'}]) {
        const unknown = await requestCode({...details,...mismatch});
        assert.match(unknown.challenge,/^[A-Za-z0-9_-]{43}$/);
        assert.equal(recoveryMessage,undefined);
      }
      const studentProof = await requestCode({...details,nic:details.nic.toLowerCase()});
      assert.deepEqual(recoveryMessage,{email:details.email,mobile:'94771234567',code:recoveryMessage.code,purpose:'reset'});
      const studentCode = recoveryMessage.code;
      await db.execute("INSERT INTO student_sessions (token_hash,registration_id,expires_at) VALUES (?, ?, UTC_TIMESTAMP()+INTERVAL 1 HOUR)",['c'.repeat(64),studentId]);
      const newStudentPassword = 'student-new-password';
      const challengeBody = {challenge:studentProof.challenge,code:studentCode,password:newStudentPassword};
      assert.equal((await recover('complete',{...challengeBody,code:studentCode==='000000'?'111111':'000000'})).status,401);
      const studentResults = await Promise.all([recover('complete',challengeBody),recover('complete',challengeBody)]);
      assert.deepEqual(studentResults.map(response=>response.status).sort(),[204,401]);
      assert.equal((await db.execute('SELECT token_hash FROM student_sessions WHERE registration_id=?',[studentId]))[0].length,0);
      const studentLogin = (password)=>fetch(url+'/student/login',{method:'POST',headers:{Origin:config.WEB_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify({mobile:details.mobile,password})});
      assert.equal((await studentLogin('student-old-password')).status,401);
      assert.equal((await studentLogin(newStudentPassword)).status,204);
      const staffProof = await requestCode({audience:'staff',email:staff.email});
      assert.equal(recoveryMessage.email,staff.email);
      assert.equal((await recover('complete',{challenge:staffProof.challenge,code:recoveryMessage.code,password:'staff-new-password'})).status,204);
      assert.equal((await request('me',null,cookie)).status,401);
      assert.equal((await db.query('SELECT COUNT(*) AS total FROM account_password_recoveries'))[0][0].total,2);
      assert.equal((await request('logout',{},cookie)).status,204);
      assert.equal((await request('me',null,cookie)).status,401);
    } finally {
      if (app) await app.close();
      config.DATABASE_URL=originalUrl;
      config.SMS_PROVIDER=originalSms;
      config.WEGAGPS_ENABLED=originalGps;
      config.STAFF_OTP_SMTP_PASSWORD=originalSmtpPassword;
    }

  } finally {
    if (db) await db.end();
    if (created) await admin.query('DROP DATABASE `' + schema + '`');
    await admin.end();
  }
});
