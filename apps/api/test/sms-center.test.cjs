const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const {test}=require('node:test');
const mysql=require('mysql2/promise');
const {SmsCenter}=require('../dist/messaging/sms-center');
const {learnerNotice,bookingNotices,registrationWelcome}=require('../dist/messaging/learner-notices');
const {FrontDeskRecords}=require('../dist/registration/front-desk');
const {DmtRepository}=require('../dist/registration/dmt-repository');
const {config}=require('../dist/infrastructure/config');
const rejects=(action,status)=>assert.rejects(action,(error)=>error.getStatus?.()===status);

test('SMS outbox validates the approved recipients, records outcomes once and sends operational notices',async()=>{
  const url=new URL(process.env.SMS_TEST_DATABASE_URL);
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
  const schema='sms_test_'+randomUUID().replaceAll('-','');
  const connection=await mysql.createConnection(url.href);
  let db;
  await connection.query(`CREATE DATABASE \`${schema}\``);
  try {
    url.pathname='/'+schema;
    db=mysql.createPool({uri:url.href,multipleStatements:true});
    for(const migration of ['001_staff','002_registrations','003_dmt_records','005_student_sessions','006_fleet','009_practical_training','010_vehicle_handover','013_vehicle_expenses',
      '015_group_training','016_front_desk','018_cashier_tender','019_pos_split_and_plans','020_account_settings','022_wegagps','023_sms_outbox','042_dmt_updates']){
      await db.query(await readFile(join(__dirname,'../migrations',migration+'.sql'),'utf8'));
    }
    const [branch,owner,vehicle,slot,booking]=Array.from({length:5},()=>randomUUID());
    await db.execute('INSERT INTO branches(id,name) VALUES (?,?)',[branch,'SMS fixture branch']);
    await db.execute("INSERT INTO staff_accounts(id,email,display_name,role,password_hash,mobile) VALUES (?,?,'Fixture owner','owner','fixture','94700000003')",[owner,'fixture-owner@example.test']);
    const [registered]=await db.execute(`INSERT INTO learner_registrations (branch_id,request_id,request_hash,registered_on,full_name,vehicle_classes,application,created_by,created_at)
      VALUES (?,?,?,UTC_DATE(),'Fixture Student','B',JSON_OBJECT('personalPhone','0700000001'),?,UTC_TIMESTAMP())`,[branch,randomUUID(),'a'.repeat(64),owner]);
    const studentId=String(registered.insertId);
    const sent=[];
    const fake={enabled:true,getGateway:()=>({send:async(number,message)=>{
      sent.push({number,message});
      return number==='94700000002'?{status:'unknown'}:{status:'accepted',providerReference:'fixture-reference'};
    }})};
    const center=new SmsCenter({mysql:db},fake);
    const input={studentIds:[studentId],numbers:['0700000001','+94 70 000 0002'],message:'Fixture notice'};
    const preview=await center.preview(input);
    assert.deepEqual(preview.recipients.map(({number})=>number),['94700000001','94700000002']);
    const send={...input,id:randomUUID(),confirmed:true,reviewedNumbers:preview.recipients.map(({number})=>number)};
    await rejects(()=>center.submit(owner,{...send,reviewedNumbers:['94700000001']}),409);
    await Promise.all([center.submit(owner,send),center.submit(owner,send)]);
    await center.run();
    await center.run();
    assert.equal(sent.length,2);
    const log=await center.history();
    assert.deepEqual(log.items.map(({status})=>status).sort(),['accepted','unknown']);
    assert.ok(log.items.every(({number})=>number.startsWith('••••')));
    assert.ok(!JSON.stringify(log).includes('Fixture notice'));

    config.SMS_PROVIDER='textlk';
    config.SMS_AUTOMATION_ENABLED='true';
    config.SMS_FLEET_ALERTS_ENABLED='true';
    config.WEGAGPS_ENABLED='true';
    config.WEGAGPS_API_KEY='fixture-provider-key';
    const transaction=await db.getConnection();
    try {
      await transaction.beginTransaction();
      await learnerNotice(transaction,studentId,'registration','registration:'+studentId,registrationWelcome('RS-000001'));
      await transaction.rollback();
      await transaction.beginTransaction();
      await learnerNotice(transaction,studentId,'registration','registration:'+studentId,registrationWelcome('RS-000001'));
      await learnerNotice(transaction,studentId,'registration','registration:'+studentId,registrationWelcome('RS-000001'));
      await transaction.commit();
    }finally {transaction.release();}
    await db.execute(`INSERT INTO fleet_vehicles(id,branch_id,registration_plate,plate_key,make,model,vehicle_class,fuel_type,starting_odometer,created_by,created_at)
      VALUES (?,?,'FIXTURE','FIXTURE','Test','Test','B','Petrol',0,?,UTC_TIMESTAMP())`,[vehicle,branch,owner]);
    await db.execute(`INSERT INTO fleet_gps_assignments(vehicle_id,device_id,linked_at,baseline_km,last_fix,last_position)
      VALUES (?,'123',UTC_TIMESTAMP()-INTERVAL 1 HOUR,0,UTC_TIMESTAMP(),JSON_OBJECT('speed',20))`,[vehicle]);
    await db.execute('INSERT INTO training_slots(id,branch_id,instructor_id,starts_at) VALUES (?,?,?,UTC_TIMESTAMP()+INTERVAL 6 HOUR)',[slot,branch,owner]);
    await db.execute(`INSERT INTO training_bookings(id,registration_id,class_code,slot_id,vehicle_id,booked_at)
      VALUES (?,?,'B',?,?,UTC_TIMESTAMP()-INTERVAL 2 HOUR)`,[booking,studentId,slot,vehicle]);
    await db.execute("UPDATE learner_registrations SET application=JSON_SET(application,'$.pricing',JSON_OBJECT('total',10000)) WHERE id=?",[studentId]);
    const desk=new FrontDeskRecords({mysql:db},fake);
    const deposit={id:randomUUID(),kind:'Deposit',method:'Cash',amount:'1000',reference:''};
    await desk.takePayment(branch,studentId,owner,deposit);
    await desk.takePayment(branch,studentId,owner,deposit);
    await desk.takePayment(branch,studentId,owner,{...deposit,id:randomUUID(),kind:'Instalment',amount:'2500'});
    const [[account]]=await db.execute('SELECT COUNT(*) AS n FROM student_accounts WHERE registration_id=?',[studentId]);
    assert.equal(Number(account.n),0);
    const dmt=new DmtRepository({mysql:db});
    const future=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',dateStyle:'short'}).format(new Date(Date.now()+3*86400_000));
    const details={reference:null,permitReceivedOn:null,retestOn:null,written:[{date:future,result:'Scheduled'}],practical:[]};
    await dmt.save(branch,studentId,owner,{revision:0,details,notifyStudent:true});
    await dmt.save(branch,studentId,owner,{revision:1,notifyStudent:true,details:{...details,written:[{date:future,result:'Failed',marks:25}],retestOn:future}});
    await dmt.save(branch,studentId,owner,{revision:2,notifyStudent:true,details:{...details,written:[{date:future,result:'Passed',marks:38}],retestOn:null}});
    const bookingDb=await db.getConnection();
    try { await bookingNotices(bookingDb,[booking],'booked'); } finally { bookingDb.release(); }
    const tomorrow=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',dateStyle:'short'}).format(new Date(Date.now()+86400_000));
    await db.execute(`INSERT INTO learner_payment_plans(registration_id,revision,baseline_paid_cents,schedule,recorded_by,recorded_at)
      VALUES (?,1,0,?,?,UTC_TIMESTAMP())`,[studentId,JSON.stringify([{dueOn:tomorrow,amount:500000}]),owner]);
    await center.scheduleInstalmentReminders(new Date(Date.parse(tomorrow+'T00:00:00+05:30')-3600000));
    await center.run();
    await center.run();
    assert.equal(sent.filter(({message})=>message.includes('instalment is due')).length,1);
    assert.equal(sent.filter(({message})=>message.includes('warm welcome')).length,1);
    assert.equal(sent.filter(({message})=>message.includes('driving lesson is confirmed')).length,1);
    assert.equal(sent.filter(({message})=>message.includes('Reminder: your lesson')).length,1);
    assert.equal(sent.filter(({message})=>message.includes('without an open approved handover')).length,1);
    const paymentMessages=sent.filter(({message})=>message.includes('Thank you for your payment'));
    assert.equal(paymentMessages.length,2);
    assert.ok(paymentMessages[0].message.includes('Total paid: LKR 1,000.00') && paymentMessages[0].message.includes('Remaining balance: LKR 9,000.00'));
    assert.ok(paymentMessages[1].message.includes('Total paid: LKR 3,500.00') && paymentMessages[1].message.includes('Remaining balance: LKR 6,500.00'));
    assert.ok(sent.some(({message})=>message.includes('Keep going!') && message.includes('25')));
    assert.ok(sent.some(({message})=>message.includes('Congratulations!') && message.includes('38')));
    assert.ok(sent.some(({message})=>message.includes('written exam is scheduled')));
    assert.ok(sent.some(({message})=>message.includes('retest is scheduled')));
    const beforeReschedule=sent.length;
    await db.execute('UPDATE training_slots SET starts_at=UTC_TIMESTAMP()+INTERVAL 2 DAY WHERE id=?',[slot]);
    const moved=await db.getConnection();
    try { await bookingNotices(moved,[booking],'rescheduled'); } finally { moved.release(); }
    await center.run();
    assert.equal(sent.slice(beforeReschedule).filter(({message})=>message.includes('driving lesson is rescheduled')).length,1);
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',dateStyle:'short'}).format(new Date());
    await db.execute(`INSERT INTO learner_payment_plans(registration_id,revision,baseline_paid_cents,schedule,recorded_by,recorded_at)
      VALUES (?,2,0,?,?,UTC_TIMESTAMP())`,[studentId,JSON.stringify([{dueOn:today,amount:500000}]),owner]);
    await center.scheduleInstalmentReminders(new Date(Date.parse(today+'T10:00:00+05:30')));
    await center.run();
    assert.equal(sent.filter(({message})=>message.includes('instalment is due today')).length,1);
    await center.run();
    assert.equal(sent.filter(({message})=>message.includes('instalment is due today')).length,1);


  } finally {
    if(db) await db.end();
    await connection.query(`DROP DATABASE \`${schema}\``);
    await connection.end();
  }
});
