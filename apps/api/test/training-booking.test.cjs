const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFile, readdir } = require('node:fs/promises');
const { join } = require('node:path');
const { test } = require('node:test');
const mysql = require('mysql2/promise');
const sharp = require('sharp');
const { scanSchema } = require('../dist/training/contracts');
const { PracticalCurriculum, practicalTopics } = require('../dist/training/curriculum');
const { accountDigitalId } = require('../dist/auth/digital-id');
const { FrontDeskRecords } = require('../dist/registration/front-desk');
const { LearnerFeedback } = require('../dist/feedback/feedback.module');
const { DmtUpdates } = require('../dist/registration/dmt-updates');
const { DmtRepository } = require('../dist/registration/dmt-repository');
const { RegistrationRepository } = require('../dist/registration/repository');
const { FleetRepository } = require('../dist/fleet/repository');
const { VehicleHandover } = require('../dist/fleet/handover');
const { TrainingService } = require('../dist/training/training.service');
const { LearningService } = require('../dist/learning/learning');

const rejectsStatus = (operation, status) => assert.rejects(async () => operation(), (error) => error.getStatus?.() === status);

test('completion validates topic entries and rejects duplicates', () => {
  const completion = { action: 'complete', qr: 'ruwansiri:student:' + 'a'.repeat(48), score: 80, comments: '' };
  assert.equal(practicalTopics.length, 14);
  assert.ok(scanSchema.safeParse({ ...completion, topics: practicalTopics }).success);
  assert.equal(scanSchema.safeParse({ ...completion, topics: ['Drive and Brake', 'drive and brake'] }).success, false);
});

test('practical bookings enforce package allowance, availability and contextual attendance with reusable IDs', async () => {
  const uri = process.env.TRAINING_TEST_DATABASE_URL;
  assert.ok(uri, 'Configure a disposable MySQL server with TRAINING_TEST_DATABASE_URL.');
  const url = new URL(uri);
  const schema = `training_test_${randomUUID().replaceAll('-', '')}`;
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Use a local test server.');
  const admin = await mysql.createConnection(uri);
  let db;
  let created = false;
  try {
    await admin.query(`CREATE DATABASE \`${schema}\` DEFAULT COLLATE utf8mb4_0900_ai_ci`);
    created = true;
    url.pathname = '/' + schema;
    db = mysql.createPool({ uri: url.toString(), multipleStatements: true });
    const migrations = join(__dirname, '../migrations');
    for (const file of (await readdir(migrations)).filter((name) => /^\d+_.*\.sql$/.test(name)).sort()) {
      await db.query(await readFile(join(migrations, file), 'utf8'));
    }
    const branch = randomUUID();
    const otherBranch = randomUUID();
    await db.execute('INSERT INTO branches (id,name) VALUES (?, ?), (?, ?)', [branch, 'Test', otherBranch, 'Other']);
    async function staff(role, branchId = branch, classCode = 'A') {
      const id = randomUUID();
      await db.execute('INSERT INTO staff_accounts (id,email,display_name,role,password_hash) VALUES (?,?,?,?,?)',
        [id, id + '@training.example', role, role, 'fixture']);
      await db.execute('INSERT INTO staff_branches (staff_id, branch_id) VALUES (?,?)', [id, branchId]);
      if (role === 'instructor') await db.execute('INSERT INTO instructor_vehicle_classes (staff_id,class_code) VALUES (?,?)',[id,classCode]);
      return { id, role, branchIds: [branchId] };
    }
    const owner = await staff('owner');
    const office = await staff('front_desk');
    const mainOffice = await staff('main_office');
    const outsideMainOffice = await staff('main_office', otherBranch);
    const outsider = await staff('front_desk', otherBranch);
    const instructor = await staff('instructor');
    const otherInstructor = await staff('instructor');
    const wrongClass = await staff('instructor',branch,'B1');
    await staff('instructor',otherBranch);
    const vehicle = randomUUID();
    await db.execute(`INSERT INTO fleet_vehicles (id,branch_id,registration_plate,plate_key,make,model,vehicle_class,fuel_type,
      starting_odometer,created_by,created_at) VALUES (?,?, 'TRAINING TEST', 'TRAINING TEST','Test','Test','A','Petrol',0,?,UTC_TIMESTAMP())`,
    [vehicle, branch, office.id]);
    async function register(branchId = branch) {
      const [row] = await db.execute(`INSERT INTO learner_registrations (branch_id,request_id,request_hash,registered_on,full_name,
        vehicle_classes,application,created_by,created_at) VALUES (?,?,?,UTC_DATE(),'Learner','A',?,?,UTC_TIMESTAMP())`,
      [branchId, randomUUID(), 'a'.repeat(64), JSON.stringify({ pricing: { lessons: [{ code: 'A', label: 'Motorcycle', lessons: 1 }] } }), office.id]);
      return String(row.insertId);
    }
    async function pass(id) {
      await db.execute(`INSERT INTO learner_dmt_revisions (registration_id,revision,details,recorded_by,recorded_at)
        VALUES (?,1,?,?,UTC_TIMESTAMP())`, [id, JSON.stringify({ written: [{ date: '2026-01-01', result: 'Passed' }] }), office.id]);
    }
    const learner = await register();
    const otherLearner = await register();
    await db.execute(`INSERT INTO student_accounts (registration_id,mobile,password_hash,created_at)
      VALUES (?, '94700000001','fixture',UTC_TIMESTAMP()), (?, '94700000002','fixture',UTC_TIMESTAMP())`, [learner, otherLearner]);
    const curriculum = new PracticalCurriculum({ mysql: db });
    const service = new TrainingService({ mysql: db }, new LearningService({ mysql: db }), curriculum);
    const defaults = await curriculum.list();
    const initialCatalogue=await curriculum.catalogue();
    const inspection=initialCatalogue.groups.find(group=>group.title==='Vehicle Inspection');
    assert.deepEqual(inspection.children.map(child=>child.title),['Exterior','Interior']);
    assert.ok(initialCatalogue.groups.find(group=>group.title==='Mechanism').children.some(child=>child.title==='air brakes'));
    assert.deepEqual(initialCatalogue.groups.find(group=>group.title==='Reverse').children.map(child=>child.title),['Straight','LHS 90°']);
    assert.ok(defaults.find(({ code }) => code === 'CE').topics.includes('Trailer Attachment and Detachment'));
    assert.ok(!defaults.find(({ code }) => code === 'A').topics.includes('Trailer Attachment and Detachment'));
    await curriculum.save('A', owner.id, { revision: 0, topics: ['Reverse (Straight)', 'Motorcycle balance'] });
    await rejectsStatus(() => curriculum.save('A', owner.id, { revision: 0, topics: ['Stale edit'] }), 409);
    const assignment = { registrationId: learner, classCode: 'A', instructor: instructor.id, vehicle };
    await rejectsStatus(() => service.student(learner), 403);
    await rejectsStatus(() => service.assign(outsider, assignment), 403);
    await rejectsStatus(() => service.assign(instructor, assignment), 403);
    await rejectsStatus(() => service.assign(office, { ...assignment,instructor:wrongClass.id }), 400);
    await service.assign(office, assignment);
    await service.assign(office, { ...assignment, registrationId: otherLearner, instructor: otherInstructor.id });
    const { LearningCatalog } = require('../dist/learning/catalog');
    const catalog = new LearningCatalog({mysql:db});
    const scopedLearning = new LearningService({mysql:db},catalog);
    const scopedAsset = randomUUID();
    await db.execute('INSERT INTO learning_media (id,mime,bytes) VALUES (?,?,?)',[scopedAsset,'image/png',Buffer.from('fixture')]);
    const theoryLesson = {kind:'theory',medium:'en',title:'Class-specific theory',published:true,category:null,body:'Example',mediaId:scopedAsset,classes:['B1']};
    const scopedTheory = await catalog.save(theoryLesson);
    assert.equal((await scopedLearning.overview(learner)).lectures.some(item=>item.id===scopedTheory.id),false);
    await rejectsStatus(()=>scopedLearning.recordReading(learner,scopedTheory.id,true),404);
    await rejectsStatus(()=>scopedLearning.attachment(learner,scopedAsset),404);
    await rejectsStatus(()=>catalog.save({...theoryLesson,classes:['wrong-code']}),400);
    const editedTheory = await catalog.save({...theoryLesson,classes:['A','B1']},scopedTheory);
    assert.deepEqual(editedTheory.classes,['A','B1']);
    assert.equal((await scopedLearning.overview(learner)).lectures.some(item=>item.id===scopedTheory.id),true);
    await scopedLearning.recordReading(learner,scopedTheory.id,true);
    assert.ok(await scopedLearning.attachment(learner,scopedAsset));
    await pass(learner);
    const learnerTraining = await service.student(learner);
    assert.deepEqual(learnerTraining.topicsByClass.A, ['Reverse (Straight)', 'Motorcycle balance']);
    assert.deepEqual(learnerTraining.instructors.map(item=>item.id).sort(),[instructor.id,otherInstructor.id].sort());
    assert.ok(learnerTraining.instructors.every(item=>item.classCode==='A' && item.label==='Motorcycle'));
    await pass(otherLearner);

    const slots = [randomUUID(), randomUUID(), randomUUID()];
    await db.execute(`INSERT INTO training_slots (id,branch_id,instructor_id,starts_at)
      VALUES (?,?,?,'2090-01-01 03:30:00'), (?,?,?,'2090-01-01 04:30:00'), (?,?,?,'2090-01-01 03:30:00')`,
    [slots[0], branch, instructor.id, slots[1], branch, instructor.id, slots[2], branch, otherInstructor.id]);
    const results = await Promise.allSettled(slots.slice(0, 2).map((slot) => service.book(learner, { slot, classCode: 'A' })));
    assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
    assert.equal(results.find(({ status }) => status === 'rejected').reason.getStatus(), 409);
    const first = results.findIndex(({ status }) => status === 'fulfilled');
    const booking = results[first].value.id;
    assert.deepEqual(await service.book(learner, { slot: slots[first], classCode: 'A' }), { id: booking });
    assert.equal((await service.student(learner)).plan[0].remaining, 0);
    const credit = { registrationId: learner, classCode: 'A', lessons: 1, amount: 1200, receipt: 'TEST-0001' };
    await rejectsStatus(() => service.credit(instructor, credit), 403);
    await service.credit(office, credit);
    await service.credit(office, credit);
    await rejectsStatus(() => service.credit(office, { ...credit, lessons: 2 }), 409);
    assert.equal((await service.student(learner)).plan[0].remaining, 1);
    await service.book(learner, { slot: slots[1 - first], classCode: 'A' });
    await rejectsStatus(() => service.book(otherLearner, { slot: slots[2], classCode: 'A' }), 409);
    await rejectsStatus(() => service.withdraw(office, slots[first]), 409);

    const [qr, repeated] = await Promise.all([
      accountDigitalId(db, 'student', learner), accountDigitalId(db, 'student', learner),
    ]);
    assert.match(qr, /^ruwansiri:student:[a-f0-9]{48}$/);
    assert.equal(qr, repeated);
    const otherQr = await accountDigitalId(db, 'student', otherLearner);
    const start = { action: 'start', qr };
    const completion = { action: 'complete', qr, topics: ['Reverse (Straight)', 'Motorcycle balance'], score: 83, comments: 'Fixture' };
    await rejectsStatus(() => service.scan(instructor, booking, start), 409);
    await db.execute('UPDATE training_slots SET starts_at=UTC_TIMESTAMP() WHERE id=?', [slots[first]]);
    await rejectsStatus(() => service.scan(instructor, booking, { ...start, qr: otherQr }), 409);
    await rejectsStatus(() => service.scan(otherInstructor, booking, start), 403);
    await rejectsStatus(() => service.scan(instructor, booking, completion), 409);
    await service.scan(instructor, booking, start);
    await rejectsStatus(() => service.scan(instructor, booking, { ...completion, topics: ['Trailer Attachment and Detachment'] }), 409);
    await rejectsStatus(() => service.scan(instructor, booking, start), 409);
    await service.scan(instructor, booking, completion);
    await rejectsStatus(() => service.scan(instructor, booking, completion), 409);
    await curriculum.save('A', owner.id, { revision: 1, topics: ['Updated motorcycle curriculum'] });
    const completed = (await service.student(learner)).bookings.find(({ id }) => id === booking);
    assert.deepEqual([completed.completed, completed.score, completed.topics], [1, 83, completion.topics]);
    const remainingBooking=(await service.student(learner)).bookings.find(item=>!item.completed);
    await db.execute('UPDATE training_slots SET starts_at=UTC_TIMESTAMP()-INTERVAL 5 MINUTE WHERE id=?',[remainingBooking.slotId]);
    const driveA={action:'start',id:randomUUID(),topic:'Updated motorcycle curriculum'};
    await rejectsStatus(()=>service.driving(office,remainingBooking.id,driveA),403);
    await service.driving(instructor,remainingBooking.id,driveA);
    await service.driving(instructor,remainingBooking.id,driveA);
    await rejectsStatus(()=>service.driving(instructor,remainingBooking.id,{action:'start',id:randomUUID(),topic:driveA.topic}),409);
    await new Promise(resolve=>setTimeout(resolve,20));
    await service.driving(instructor,remainingBooking.id,{action:'stop',id:driveA.id,comments:'Reverse'});
    const driveB={...driveA,id:randomUUID()};
    await service.driving(instructor,remainingBooking.id,driveB);
    await new Promise(resolve=>setTimeout(resolve,20));
    await service.driving(instructor,remainingBooking.id,{action:'stop',id:driveB.id,comments:'Second turn'});
    await service.driving(instructor,remainingBooking.id,{action:'finish',score:90,comments:'Completed'});
    assert.equal((await service.student(learner)).bookings.find(item=>item.id===remainingBooking.id).periods.length,2);
    const employee = await accountDigitalId(db, 'employee', instructor.id);
    assert.equal(employee, await accountDigitalId(db, 'employee', instructor.id));
    const officeId = await accountDigitalId(db, 'employee', office.id);
    const handovers = new VehicleHandover({ mysql: db });
    const listed = await handovers.list(instructor, branch);
    assert.deepEqual(listed.vehicles.map(({ id }) => id), [vehicle]);
    assert.deepEqual((await handovers.list(otherInstructor, branch)).vehicles.map(({ id }) => id), [vehicle]);
    const noAssignment = await staff('instructor');
    await rejectsStatus(() => handovers.create(noAssignment, branch, { vehicle, purpose: 'Refuelling', notes: 'Fixture' }), 409);
    const receipt = (await sharp({ create: { width: 320, height: 250, channels: 3, background: '#eeeeee' } }).jpeg().toBuffer()).toString('base64');
    for (let trip = 0; trip < 2; trip++) {
      const request = await handovers.create(instructor, branch, {
        vehicle, purpose: 'Refuelling', notes: 'Fixture',
      });
      await rejectsStatus(() => handovers.release(outsider, branch, request.id, employee), 403);
      await rejectsStatus(() => handovers.release(office, branch, request.id, officeId), 409);
      await handovers.release(office, branch, request.id, employee);
      await rejectsStatus(() => handovers.release(office, branch, request.id, employee), 409);
      const expense = { id: randomUUID(), kind: 'Fuel', description: 'Fixture', amount: '1500.50', receipt };
      await rejectsStatus(() => handovers.recordExpense(otherInstructor, branch, request.id, expense), 403);
      await rejectsStatus(() => handovers.recordExpense(instructor, branch, request.id, { ...expense, receipt: 'aGVsbG8=' }), 400);
      await handovers.recordExpense(instructor, branch, request.id, expense);
      await handovers.recordExpense(instructor, branch, request.id, expense);
      const records = await handovers.expenses(office, branch, request.id);
      assert.equal(records.length, 1);
      assert.equal(Number(records[0].amount), 1500.50);
      assert.ok((await handovers.receipt(office, branch, request.id, expense.id)).jpeg.length);
      await rejectsStatus(() => handovers.receipt(otherInstructor, branch, request.id, expense.id), 403);
      const fuel = randomUUID();
      await db.execute(`INSERT INTO fleet_fuel (id,vehicle_id,filled_on,odometer,litres,total_cost,created_by,created_at)
        VALUES (?,?,UTC_DATE(),1,4.5,1500.50,?,UTC_TIMESTAMP())`, [fuel,vehicle,office.id]);
      assert.deepEqual((await handovers.fleetLinks(mainOffice, branch, request.id, expense.id)).map(({ id }) => id), [fuel]);
      await rejectsStatus(() => handovers.fleetLinks(outsideMainOffice, branch, request.id, expense.id), 403);
      await rejectsStatus(() => handovers.linkFleet(instructor, branch, request.id, expense.id, { kind: 'fuel', record: fuel }), 403);
      await handovers.linkFleet(mainOffice, branch, request.id, expense.id, { kind: 'fuel', record: fuel });
      await handovers.linkFleet(mainOffice, branch, request.id, expense.id, { kind: 'fuel', record: fuel });
      assert.equal((await handovers.expenses(office, branch, request.id))[0].fleetRecord, fuel);
      await rejectsStatus(() => handovers.returned(office, branch, request.id, officeId), 409);
      await handovers.returned(office, branch, request.id, employee);
      await rejectsStatus(() => handovers.returned(office, branch, request.id, employee), 409);
    }

    // Shared fleet vehicles remain unassigned and use a single handover lock across branches.
    const fleet = new FleetRepository({ mysql: db });
    const shared = randomUUID();
    const pending = randomUUID();
    const vehicleInput = {id:shared,plate:'SHARED TEST',make:'Test',model:'Test',vehicleClass:'A',fuelType:'Petrol',startingOdometer:0};
    const excludedBranch=randomUUID();
    await db.execute('INSERT INTO branches(id,name) VALUES (?,?)',[excludedBranch,'Not assigned']);
    await fleet.create(null,owner.id,{...vehicleInput,branchIds:[branch,otherBranch]});
    const globalVehicle=randomUUID();
    await fleet.create(null,owner.id,{...vehicleInput,id:globalVehicle,plate:'GLOBAL TEST',branchIds:[]});
    assert.ok((await handovers.list(owner,excludedBranch)).vehicles.some(({id})=>id===globalVehicle));
    assert.ok(!(await handovers.list(owner,excludedBranch)).vehicles.some(({id})=>id===shared));
    await rejectsStatus(()=>handovers.create(owner,excludedBranch,{vehicle:shared,purpose:'Refuelling',notes:'Excluded branch'}),409);
    await db.execute(`INSERT INTO fleet_vehicles (id,registration_plate,plate_key,created_by,created_at) VALUES (?,?,?, ?,UTC_TIMESTAMP())`,[pending,'PENDING','PENDING',owner.id]);
    const crossInstructor = await staff('instructor', otherBranch);
    const crossLearner = await register(otherBranch);
    const sharedLearner = await register();
    await pass(crossLearner); await pass(sharedLearner);
    await service.assign(outsider,{registrationId:crossLearner,classCode:'A',instructor:crossInstructor.id,vehicle:shared});
    await service.assign(office,{registrationId:sharedLearner,classCode:'A',instructor:instructor.id,vehicle:shared});
    assert.ok((await handovers.list(crossInstructor,otherBranch)).vehicles.some(({id,shared:flag})=>id===shared && flag));
    assert.ok((await handovers.list(instructor,branch)).vehicles.some(({id})=>id===shared));
    assert.ok(!(await handovers.list(owner,branch)).vehicles.some(({id})=>id===pending));
    await rejectsStatus(()=>handovers.create(crossInstructor,otherBranch,{vehicle,purpose:'Refuelling',notes:'Wrong branch'}),409);
    const firstRequest=await handovers.create(instructor,branch,{vehicle:shared,purpose:'Refuelling',notes:'Shared fixture'});
    assert.ok((await handovers.list(crossInstructor,otherBranch)).vehicles.find(({id})=>id===shared).busy);
    await rejectsStatus(()=>handovers.create(crossInstructor,otherBranch,{vehicle:shared,purpose:'Refuelling',notes:'Shared fixture'}),409);
    await rejectsStatus(()=>handovers.release(outsider,otherBranch,firstRequest.id,employee),409);
    await handovers.release(office,branch,firstRequest.id,employee);
    await rejectsStatus(()=>fleet.edit(null,otherBranch,owner.id,vehicleInput),409);
    await rejectsStatus(()=>fleet.remove(null,shared,owner.id),409);
    await handovers.returned(office,branch,firstRequest.id,employee);
    const crossRequest=await handovers.create(crossInstructor,otherBranch,{vehicle:shared,purpose:'Refuelling',notes:'Shared fixture'});
    const crossQr=await accountDigitalId(db,'employee',crossInstructor.id);
    await handovers.release(outsider,otherBranch,crossRequest.id,crossQr);
    const roadside={id:randomUUID(),kind:'Tyre puncture repair',description:'Fixture patch',amount:'300',receipt};
    await handovers.recordExpense(crossInstructor,otherBranch,crossRequest.id,roadside);
    assert.equal((await handovers.expenses(outsider,otherBranch,crossRequest.id))[0].kind,'Tyre puncture repair');
    await handovers.returned(outsider,otherBranch,crossRequest.id,crossQr);
    const [[stillShared]]=await db.execute('SELECT branch_id AS branch FROM fleet_vehicles WHERE id=?',[shared]);
    assert.equal(stillShared.branch,null);
    const crossSlots=[randomUUID(),randomUUID()];
    await db.execute(`INSERT INTO training_slots(id,branch_id,instructor_id,starts_at) VALUES (?,?,?,'2090-02-01 04:30:00'),(?,?,?,'2090-02-01 04:30:00')`,
      [crossSlots[0],branch,instructor.id,crossSlots[1],otherBranch,crossInstructor.id]);
    const crossBookings=await Promise.allSettled([service.book(sharedLearner,{slot:crossSlots[0],classCode:'A'}),service.book(crossLearner,{slot:crossSlots[1],classCode:'A'})]);
    assert.equal(crossBookings.filter(({status})=>status==='fulfilled').length,1);
    assert.equal(crossBookings.find(({status})=>status==='rejected').reason.getStatus(),409);
    await rejectsStatus(()=>fleet.remove(null,shared,owner.id),409);
    await fleet.remove(null,pending,owner.id);
    assert.ok(!(await fleet.list(null)).some(({id})=>id===pending));

    // Main office staff record a historical group notebook session in one transaction.
    const notebookLearners=[await register(),await register()];
    for(const id of notebookLearners) await pass(id);
    const manualStart=new Date(Date.now()-3*3600_000);manualStart.setUTCSeconds(0,0);
    const at=minutes=>new Date(manualStart.getTime()+minutes*60_000).toISOString();
    const manual={id:randomUUID(),branch,instructor:instructor.id,vehicle:shared,startsAt:at(0),entries:notebookLearners.map((id,index)=>({registrationId:id,startedAt:at(0),completedAt:at(40),periods:[{id:randomUUID(),topic:'Updated motorcycle curriculum',startedAt:at(index*10),completedAt:at(index*10+5),comments:''},{id:randomUUID(),topic:'Updated motorcycle curriculum',startedAt:at(index*10+20),completedAt:at(index*10+25),comments:''}],topics:['Updated motorcycle curriculum'],score:index?null:82,comments:'Notebook fixture'}))};
    await rejectsStatus(()=>service.recordManual(outsider,manual),403);
    await rejectsStatus(()=>service.recordManual(outsideMainOffice,manual),403);
    await rejectsStatus(()=>service.recordManual(instructor,manual),403);
    const overlapping={...manual,entries:[manual.entries[0],{...manual.entries[1],startedAt:at(0),periods:[{...manual.entries[1].periods[0],startedAt:at(1),completedAt:at(4)}]}]};
    await rejectsStatus(()=>service.recordManual(office,overlapping),409);
    await service.recordManual(mainOffice,manual);
    await service.recordManual(mainOffice,manual);
    assert.equal((await service.student(notebookLearners[0])).bookings[0].periods.length,2);
    const [[manualCount]]=await db.execute('SELECT COUNT(*) AS n FROM training_manual_entries WHERE session_id=?',[manual.id]);assert.equal(Number(manualCount.n),2);
    assert.equal((await service.student(notebookLearners[0])).plan[0].remaining,0);
    assert.equal((await service.student(notebookLearners[1])).bookings[0].manual,1);
    await rejectsStatus(()=>service.recordManual(office,{...manual,id:randomUUID(),startsAt:at(60),entries:[{...manual.entries[0],startedAt:at(60),completedAt:at(75),periods:undefined}]}),409);

    const feedback=new LearnerFeedback({mysql:db});
    const practical=(await feedback.contexts(notebookLearners[0],'practical','SHARED'))[0];
    assert.ok(practical && practical.score===82);
    await rejectsStatus(()=>feedback.create(notebookLearners[1],{id:randomUUID(),category:'Complaint',subject:'Other lesson',body:'Fixture',context:{kind:'practical',id:practical.id}}),404);
    const feedbackInput={id:randomUUID(),category:'Complaint',subject:'Notebook feedback',body:'Fixture',context:{kind:'practical',id:practical.id}};
    const ticket=await feedback.create(notebookLearners[0],feedbackInput);
    assert.equal(ticket.context.title,practical.title);
    assert.equal((await feedback.create(notebookLearners[0],feedbackInput)).messages.length,1);
    await rejectsStatus(()=>feedback.detail(ticket.id,notebookLearners[1]),404);
    await rejectsStatus(()=>feedback.reply(ticket.id,{id:randomUUID(),body:'Unauthorised'},{registration:notebookLearners[1]}),404);
    const replied=await feedback.reply(ticket.id,{id:randomUUID(),body:'Owner reply'},{owner:owner.id});assert.equal(replied.status,'In review');
    assert.equal((await feedback.detail(ticket.id,notebookLearners[0])).messages.length,2);
    assert.equal((await feedback.ownerList({search:'Notebook feedback',branch,offset:0})).items.length,1);
    await feedback.status(ticket.id,owner.id,'Resolved');assert.equal((await feedback.detail(ticket.id,notebookLearners[0])).status,'Resolved');

    const dmt=new DmtRepository({mysql:db});const updates=new DmtUpdates({mysql:db});
    const {details,revision}=await dmt.get(branch,notebookLearners[0]);
    const examDetails={...details,reference:null,permitReceivedOn:null,retestOn:null,written:[{date:'2026-01-01',result:'Passed',marks:38}],practical:[{date:'2090-01-01',result:'Scheduled'}]};
    await dmt.save(branch,notebookLearners[0],owner.id,{revision,details:examDetails,notifyStudent:false,evidence:[receipt]});
    const [[preference]]=await db.execute("SELECT enabled FROM learner_dmt_notification_preferences WHERE registration_id=? AND exam_type='practical'",[notebookLearners[0]]);assert.equal(preference.enabled,0);
    const custom={id:randomUUID(),title:'DMT appointment note',date:'2026-12-18',notes:'Custom fixture',marks:30,notifyStudent:false,evidence:[receipt]};
    await updates.custom(branch,notebookLearners[0],owner.id,custom);await updates.custom(branch,notebookLearners[0],owner.id,custom);
    const history=await updates.list(branch,notebookLearners[0]);assert.equal(history.length,2);assert.ok((await updates.page(branch,notebookLearners[0],custom.id,1)).jpeg);
    await rejectsStatus(()=>updates.page(otherBranch,notebookLearners[0],custom.id,1),404);
    const [[notice]]=await db.execute("SELECT COUNT(*) AS n FROM sms_outbox WHERE registration_id=? AND category IN ('exam_result','dmt_custom')",[notebookLearners[0]]);assert.equal(Number(notice.n),0);
    const directory=new RegistrationRepository({mysql:db});
    const found=await directory.recent(branch,undefined,true,'all',{search:`RS-${notebookLearners[0].padStart(6,'0')}`,vehicleClass:'A',medium:'en',card:'pending'});assert.equal(found.items.length,1);assert.equal(found.items[0].id,notebookLearners[0]);
    assert.equal((await directory.recent(otherBranch,undefined,false,'all',{search:`RS-${notebookLearners[0].padStart(6,'0')}`})).items.length,0);

    const frontDesk = new FrontDeskRecords({ mysql: db });
    const paymentLearner = await register();
    await db.execute("UPDATE learner_registrations SET application=JSON_SET(application,'$.pricing.total',10) WHERE id=?", [paymentLearner]);
    const deposits = [randomUUID(), randomUUID()].map((id) => ({ id, kind: 'Deposit', method: 'Cash', amount: '7.50', reference: '' }));
    const payments = await Promise.allSettled(deposits.map((input) => frontDesk.takePayment(branch,paymentLearner,office.id,input)));
    assert.equal(payments.filter(({ status }) => status === 'fulfilled').length, 1);
    assert.equal(payments.find(({ status }) => status === 'rejected').reason.getStatus(), 409);
    const paidIndex = payments.findIndex(({ status }) => status === 'fulfilled');
    assert.equal((await frontDesk.takePayment(branch,paymentLearner,office.id,deposits[paidIndex])).receipt, payments[paidIndex].value.receipt);
    assert.equal((await frontDesk.record(branch,paymentLearner)).balance, 250);
    await rejectsStatus(() => frontDesk.updateChecklist(branch,paymentLearner,office.id,{ type:'licence_copy',received:true }),409);
    await rejectsStatus(() => frontDesk.record(otherBranch,paymentLearner),404);

    const group = [];
    for (let index = 0; index < 3; index++) {
      const id = await register();
      await pass(id);
      await service.assign(office, { ...assignment, registrationId: id });
      group.push(id);
    }
    const colomboTomorrow = new Date(Date.now() + 86400000 + 19800000).toISOString().slice(0,10);
    for (const [hour, capacity] of [[9, 2], [10, 2]]) {
      await service.slot(instructor, { branch, date: colomboTomorrow, hour, capacity });
    }
    const offered = (await service.student(group[0])).slots;
    assert.equal(offered[0].seats, 2);
    const [firstGroup, secondGroup] = offered;
    const groupResults = await Promise.allSettled(group.map((id) => service.book(id, { slot: firstGroup.id, classCode: 'A' })));
    const enrolled = groupResults.flatMap((result, index) => result.status === 'fulfilled' ? [{ learner: group[index], booking: result.value.id }] : []);
    assert.equal(enrolled.length, 2);
    assert.equal(groupResults.find(({ status }) => status === 'rejected').reason.getStatus(), 409);
    const [moving, staying] = enrolled;
    assert.equal((await service.student(moving.learner)).plan[0].remaining, 0);
    await rejectsStatus(() => service.moveBooking(staying.learner, moving.booking, secondGroup.id), 404);
    await service.moveBooking(moving.learner, moving.booking, secondGroup.id);
    assert.equal((await service.student(moving.learner)).plan[0].remaining, 0);
    assert.equal((await service.student(moving.learner)).bookings[0].slotId, secondGroup.id);
    const third = group.find((id) => !enrolled.some(({ learner }) => learner === id));
    await service.book(third, { slot: firstGroup.id, classCode: 'A' });
    await rejectsStatus(() => service.changeSlot(otherInstructor, firstGroup.id), 403);
    await rejectsStatus(() => service.changeSlot(instructor, firstGroup.id, { date: colomboTomorrow, hour: 10 }), 409);
    await service.changeSlot(instructor, firstGroup.id, { date: colomboTomorrow, hour: 11 });
    for (const id of [staying.learner, third]) {
      const view = await service.student(id);
      assert.equal(view.bookings[0].moved, 1);
      assert.equal(view.bookings[0].startsAt, colomboTomorrow + 'T05:30:00Z');
      assert.equal(view.plan[0].remaining, 0);
    }
    await service.changeSlot(instructor, firstGroup.id);
    await service.changeSlot(instructor, firstGroup.id);
    for (const id of [staying.learner, third]) {
      const view = await service.student(id);
      assert.equal(view.bookings[0].cancelled, 1);
      assert.equal(view.plan[0].remaining, 1);
    }
    assert.equal((await service.student(moving.learner)).plan[0].remaining, 0);
    await service.slot(instructor, { branch, date: colomboTomorrow, hour: 11, capacity: 2 });
    const freshSlot=(await service.student(third)).slots.find(slot=>slot.startsAt===colomboTomorrow+'T05:30:00Z');
    const liveA=await service.book(third,{slot:freshSlot.id,classCode:'A'});
    const liveB=await service.book(staying.learner,{slot:freshSlot.id,classCode:'A'});
    await db.execute('UPDATE training_slots SET starts_at=UTC_TIMESTAMP()-INTERVAL 10 MINUTE WHERE id=?',[freshSlot.id]);
    const topic='Updated motorcycle curriculum';
    await rejectsStatus(()=>service.planTopic(otherInstructor,liveA.id,topic),403);
    await rejectsStatus(()=>service.planTopic(instructor,liveA.id,'Invalid topic'),400);
    await service.planTopic(instructor,liveA.id,topic);
    const lessonMaterials=new LearningService({mysql:db},{list:async()=>[
      {id:1,kind:'practical',classes:['A'],lessonTopic:topic},
      {id:2,kind:'practical',classes:['A'],lessonTopic:'Different lesson'},
      {id:3,kind:'practical',classes:['B'],lessonTopic:topic},
    ]});
    assert.deepEqual((await lessonMaterials.practical(third)).map(item=>item.id),[1]);

    const turnA={action:'start',id:randomUUID(),topic},turnB={action:'start',id:randomUUID(),topic};
    await service.driving(instructor,liveA.id,turnA);
    await rejectsStatus(()=>service.driving(instructor,liveB.id,turnB),409);
    await new Promise(resolve=>setTimeout(resolve,20));
    await service.driving(instructor,liveA.id,{action:'stop',id:turnA.id,comments:''});
    await service.driving(instructor,liveB.id,turnB);
    await new Promise(resolve=>setTimeout(resolve,20));
    await service.driving(instructor,liveB.id,{action:'stop',id:turnB.id,comments:''});
    const secondA={...turnA,id:randomUUID()};
    await service.driving(instructor,liveA.id,secondA);
    await new Promise(resolve=>setTimeout(resolve,20));
    await service.driving(instructor,liveA.id,{action:'stop',id:secondA.id,comments:''});
    await service.driving(instructor,liveA.id,{action:'finish',score:null,comments:''});
    await service.driving(instructor,liveB.id,{action:'finish',score:null,comments:''});
    assert.deepEqual((await service.student(third)).bookings.find(booking=>booking.id===liveA.id).periods.map(period=>period.id),[turnA.id,secondA.id]);
    assert.deepEqual((await service.student(staying.learner)).bookings.find(booking=>booking.id===liveB.id).periods.map(period=>period.id),[turnB.id]);
    const draft=await curriculum.catalogue();
    const previousTopic=draft.groups.find(group=>group.title===topic);
    const newGroup={id:randomUUID(),title:'Motorcycle handling',children:[{id:randomUUID(),title:'Balance'},{id:randomUUID(),title:'Slow turns'}]};
    const update={revision:draft.revision,sourceVersion:draft.sourceVersion,groups:[...draft.groups,newGroup],
      assignments:draft.assignments.map(item=>item.code==='A'?{...item,groups:[{groupId:newGroup.id,childIds:[newGroup.children[0].id]}]}:item)};
    await curriculum.saveCatalogue(owner.id,update);
    assert.deepEqual((await service.student(third)).topicsByClass.A,['Motorcycle handling (Balance)']);
    assert.ok(!(await curriculum.list()).find(row=>row.code==='B').topics.includes('Motorcycle handling (Balance)'));
    await rejectsStatus(()=>curriculum.saveCatalogue(owner.id,update),409);
    const saved=await curriculum.catalogue();
    const renamed={...newGroup,title:'Low speed control',children:[{...newGroup.children[0],title:'Steady balance'}]};
    await curriculum.saveCatalogue(owner.id,{revision:saved.revision,sourceVersion:saved.sourceVersion,
      groups:saved.groups.filter(group=>group.id!==previousTopic.id).map(group=>group.id===newGroup.id?renamed:group),
      assignments:saved.assignments.map(item=>({...item,groups:item.groups.filter(group=>group.groupId!==previousTopic.id)}))});
    assert.deepEqual((await service.student(third)).topicsByClass.A,['Low speed control (Steady balance)']);
    assert.equal((await service.student(third)).bookings.find(booking=>booking.id===liveA.id).periods[0].topic,topic);

  } finally {
    try {
      await db?.end();
      if (created) await admin.query(`DROP DATABASE \`${schema}\``);
    } finally {
      await admin.end();
    }
  }
});
