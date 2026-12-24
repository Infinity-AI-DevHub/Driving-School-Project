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
const {ExamSms}=require('../dist/registration/exam-sms');
const {learnerMessage,studentLogin,customDmtUpdate}=require('../dist/messaging/sms-templates');
const {dmtUpdateSchema}=require('../dist/registration/dmt-contracts');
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
    for(const migration of ['001_staff','002_registrations','003_dmt_records','004_sms_delivery','005_student_sessions','006_fleet','009_practical_training','010_vehicle_handover','013_vehicle_expenses',
      '015_group_training','016_front_desk','018_cashier_tender','019_pos_split_and_plans','020_account_settings','022_wegagps','023_sms_outbox','030_student_first_password','042_dmt_updates','051_bilingual_student_sms','052_booking_lesson_topic']){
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


    for (const [index,medium,script] of [[3,'en',/[a-z]/i],[4,'si',/[\u0D80-\u0DFF]/],[5,'ta',/[\u0B80-\u0BFF]/]]) {
      const number=`9470000000${index}`;
      const [registration]=await db.execute(`INSERT INTO learner_registrations(branch_id,request_id,request_hash,registered_on,full_name,vehicle_classes,application,created_by,created_at)
        VALUES (?,?,?,UTC_DATE(),?,'B',JSON_OBJECT('personalPhone',?,'theoryMedium',?,'pricing',JSON_OBJECT('total',10000)),?,UTC_TIMESTAMP())`,
        [branch,randomUUID(),'a'.repeat(64),`Fixture ${medium}`,`070000000${index}`,medium,owner]);
      const id=String(registration.insertId);
      const connection=await db.getConnection();
      try { await connection.beginTransaction(); await learnerNotice(connection,id,'registration',`registration:${id}`,registrationWelcome('RS-000123')); await connection.commit(); }
      finally {connection.release();}
      await desk.takePayment(branch,id,owner,{...deposit,id:randomUUID()});
      await desk.createStudentAccount(branch,id,owner,'password123');
      const dmtFields={reference:null,permitReceivedOn:null,retestOn:null,written:[{date:today,result:'Passed'}],practical:[{date:today,result:'Scheduled'}],dsrNumber:'0001',mtNumber:'MT/123',certificateNumber:'CERT-42'};
      const added=await dmt.save(branch,id,owner,dmtUpdateSchema.parse({revision:0,details:dmtFields}));
      assert.equal(added.details.dsrNumber,'0001');
      const edited=await dmt.save(branch,id,owner,dmtUpdateSchema.parse({revision:1,details:{...dmtFields,dsrNumber:'0002',certificateNumber:null}}));
      assert.equal(edited.details.dsrNumber,'0002'); assert.equal(edited.details.certificateNumber,null);
      const legacy={reference:null,permitReceivedOn:null,retestOn:null,written:[{date:future,result:'Scheduled'}],practical:[]};
      const saved=await dmt.save(branch,id,owner,{revision:2,details:legacy,notifyStudent:true});
      assert.equal(saved.details.mtNumber,'MT/123');assert.equal(saved.details.dsrNumber,'0002');
      await rejects(()=>dmt.save(branch,id,owner,{revision:1,details:{...legacy,mtNumber:'stale'}}),409);
      const exam=new ExamSms(fake,dmt,{mysql:db,publisher:{withCommandOptions:()=>({eval:async()=>1})}});
      await exam.send(branch,id,owner,{examType:'written',date:future});
      const studentSlot=randomUUID(), studentBooking=randomUUID();
      await db.execute('INSERT INTO training_slots(id,branch_id,instructor_id,starts_at) VALUES (?,?,?,UTC_TIMESTAMP()+INTERVAL ? HOUR)',[studentSlot,branch,owner,10+index]);
      await db.execute("INSERT INTO training_bookings(id,registration_id,class_code,slot_id,vehicle_id,booked_at) VALUES (?,?,'B',?,?,UTC_TIMESTAMP()-INTERVAL 2 HOUR)",[studentBooking,id,studentSlot,vehicle]);
      const bookingConnection=await db.getConnection();try{await bookingNotices(bookingConnection,[studentBooking],'booked');}finally{bookingConnection.release();}
      await db.execute('INSERT INTO learner_payment_plans(registration_id,revision,baseline_paid_cents,schedule,recorded_by,recorded_at) VALUES (?,1,0,?,?,UTC_TIMESTAMP())',[id,JSON.stringify([{dueOn:tomorrow,amount:500000}]),owner]);
      await center.scheduleInstalmentReminders(new Date(Date.parse(tomorrow+'T10:00:00+05:30')-86400000));
      const [[queued]]=await db.execute('SELECT message FROM sms_outbox WHERE event_key=?',[`registration:${id}`]);
      assert.equal(queued.message,learnerMessage(medium,registrationWelcome('RS-000123')));
      await center.run(); await center.run();
      const received=sent.filter(item=>item.number===number).map(item=>item.message);
      assert.ok(received.length>=7,`${medium}: ${received.length} received`);
      assert.ok(received.every(message=>script.test(message.includes(': ') ? message.slice(message.indexOf(': ')+2) : message)),`Wrong medium ${medium}`);
      assert.ok(received.includes(studentLogin(medium,config.STUDENT_LOGIN_URL ?? new URL('/login',config.WEB_ORIGIN).href,`070000000${index}`,'password123')));
      if(medium==='en'){
        assert.ok(received.every(message=>!/[\u0D80-\u0DFF\u0B80-\u0BFF]/.test(message)));
      }else{
        assert.ok(received.every(message=>message.includes('\n\nRuwansiri Driving School')), 'Each localized automatic message contains an English version.');
        assert.ok(queued.message.endsWith(learnerMessage('en',registrationWelcome('RS-000123'))));
        const longTemplate=customDmtUpdate('X'.repeat(160),future,100);
        const longMessage=learnerMessage(medium,longTemplate);
        assert.ok(longMessage.length>480);
        const longConnection=await db.getConnection();
        try{await learnerNotice(longConnection,id,'exam_result',`long:${id}`,longTemplate);}finally{longConnection.release();}
        const [[longQueued]]=await db.execute('SELECT message FROM sms_outbox WHERE event_key=?',[`long:${id}`]);
        assert.equal(longQueued.message,longMessage);
        const manual={studentIds:[id],numbers:[],message:medium==='si'?'පණිවිඩය':'செய்தி',medium};
        await rejects(()=>center.preview(manual),400);
        await rejects(()=>center.preview({studentIds:[id],numbers:[],message:manual.message}),400);
        const englishMessage='English notice';
        const combined=await center.preview({...manual,englishMessage});
        assert.equal(combined.message,manual.message+'\n\n'+englishMessage);
        const manualId=randomUUID();
        await center.submit(owner,{...manual,englishMessage,id:manualId,confirmed:true,reviewedNumbers:[number]});
        const [[manualQueued]]=await db.execute('SELECT message FROM sms_outbox WHERE campaign_id=?',[manualId]);
        assert.equal(manualQueued.message,combined.message);
        await center.run();
        assert.ok(sent.some(item=>item.number===number&&item.message===combined.message));
      }
      const filtered=await center.directory({search:`Fixture ${medium}`,medium});
      assert.equal(filtered[0].medium,medium);
      if(medium!=='en')await rejects(()=>center.preview({studentIds:[id],numbers:[],message:'Example',medium:'en'}),400);
      const [[history]]=await db.execute('SELECT details FROM learner_dmt_revisions WHERE registration_id=? AND revision=1',[id]);
      assert.equal((typeof history.details==='string'?JSON.parse(history.details):history.details).dsrNumber,'0001');
    }
  } finally {
    if(db) await db.end();
    await connection.query(`DROP DATABASE \`${schema}\``);
    await connection.end();
  }
});
