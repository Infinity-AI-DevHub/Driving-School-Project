const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { test } = require('node:test');
const mysql = require('mysql2/promise');
const sharp = require('sharp');
const { scanSchema, topics } = require('../dist/training/contracts');
const { accountDigitalId } = require('../dist/auth/digital-id');
const { VehicleHandover } = require('../dist/fleet/handover');
const { TrainingService } = require('../dist/training/training.service');
const { LearningService } = require('../dist/learning/learning');

const rejectsStatus = (operation, status) => assert.rejects(async () => operation(), (error) => error.getStatus?.() === status);

test('completion validates the current practical lesson checklist', () => {
  const completion = { action: 'complete', qr: 'ruwansiri:student:' + 'a'.repeat(48), score: 80, comments: '' };
  assert.equal(topics.length, 7);
  assert.ok(scanSchema.safeParse({ ...completion, topics }).success);
  assert.equal(scanSchema.safeParse({ ...completion, topics: ['Reversing'] }).success, false);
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
    await admin.query(`CREATE DATABASE \`${schema}\` DEFAULT COLLATE utf8mb4_unicode_ci`);
    created = true;
    url.pathname = '/' + schema;
    db = mysql.createPool({ uri: url.toString(), multipleStatements: true });
    for (const file of ['001_staff', '002_registrations', '003_dmt_records', '005_student_sessions', '006_fleet', '009_practical_training', '010_vehicle_handover', '011_digital_ids', '013_vehicle_expenses']) {
      await db.query(await readFile(join(__dirname, '../migrations', file + '.sql'), 'utf8'));
    }
    const branch = randomUUID();
    const otherBranch = randomUUID();
    await db.execute('INSERT INTO branches (id,name) VALUES (?, ?), (?, ?)', [branch, 'Test', otherBranch, 'Other']);
    async function staff(role, branchId = branch) {
      const id = randomUUID();
      await db.execute('INSERT INTO staff_accounts (id,email,display_name,role,password_hash) VALUES (?,?,?,?,?)',
        [id, id + '@training.example', role, role, 'fixture']);
      await db.execute('INSERT INTO staff_branches (staff_id, branch_id) VALUES (?,?)', [id, branchId]);
      return { id, role, branchIds: [branchId] };
    }
    const office = await staff('front_desk');
    const outsider = await staff('front_desk', otherBranch);
    const instructor = await staff('instructor');
    const otherInstructor = await staff('instructor');
    const vehicle = randomUUID();
    await db.execute(`INSERT INTO fleet_vehicles (id,branch_id,registration_plate,plate_key,make,model,vehicle_class,fuel_type,
      starting_odometer,created_by,created_at) VALUES (?,?, 'TRAINING TEST', 'TRAINING TEST','Test','Test','A','Petrol',0,?,UTC_TIMESTAMP())`,
    [vehicle, branch, office.id]);
    async function register() {
      const [row] = await db.execute(`INSERT INTO learner_registrations (branch_id,request_id,request_hash,registered_on,full_name,
        vehicle_classes,application,created_by,created_at) VALUES (?,?,?,UTC_DATE(),'Learner','A',?,?,UTC_TIMESTAMP())`,
      [branch, randomUUID(), 'a'.repeat(64), JSON.stringify({ pricing: { lessons: [{ code: 'A', label: 'Motorcycle', lessons: 1 }] } }), office.id]);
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
    const service = new TrainingService({ mysql: db }, new LearningService({ mysql: db }));
    const assignment = { registrationId: learner, classCode: 'A', instructor: instructor.id, vehicle };
    await rejectsStatus(() => service.student(learner), 403);
    await rejectsStatus(() => service.assign(outsider, assignment), 403);
    await rejectsStatus(() => service.assign(instructor, assignment), 403);
    await service.assign(office, assignment);
    await service.assign(office, { ...assignment, registrationId: otherLearner, instructor: otherInstructor.id });
    await pass(learner);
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
    const completion = { action: 'complete', qr, topics: ['Reverse (straight and turn)', 'Road signals'], score: 83, comments: 'Fixture' };
    await rejectsStatus(() => service.scan(instructor, booking, start), 409);
    await db.execute('UPDATE training_slots SET starts_at=UTC_TIMESTAMP() WHERE id=?', [slots[first]]);
    await rejectsStatus(() => service.scan(instructor, booking, { ...start, qr: otherQr }), 409);
    await rejectsStatus(() => service.scan(otherInstructor, booking, start), 403);
    await rejectsStatus(() => service.scan(instructor, booking, completion), 409);
    await service.scan(instructor, booking, start);
    await rejectsStatus(() => service.scan(instructor, booking, start), 409);
    await service.scan(instructor, booking, completion);
    await rejectsStatus(() => service.scan(instructor, booking, completion), 409);
    const completed = (await service.student(learner)).bookings.find(({ id }) => id === booking);
    assert.deepEqual([completed.completed, completed.score, completed.topics], [1, 83, completion.topics]);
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
      await rejectsStatus(() => handovers.returned(office, branch, request.id, officeId), 409);
      await handovers.returned(office, branch, request.id, employee);
      await rejectsStatus(() => handovers.returned(office, branch, request.id, employee), 409);
    }
  } finally {
    try {
      await db?.end();
      if (created) await admin.query(`DROP DATABASE \`${schema}\``);
    } finally {
      await admin.end();
    }
  }
});
