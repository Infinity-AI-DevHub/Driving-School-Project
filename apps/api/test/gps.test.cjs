const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { test } = require('node:test');
const mysql = require('mysql2/promise');
const { WebSocketServer } = require('ws');
const { currentIgnition, positions, WegaGps } = require('../dist/gps/wegagps');
const { FleetRepository } = require('../dist/fleet/repository');
const { geofenceBoundary } = require('../dist/gps/geofences');
const { GpsScheduledReports } = require('../dist/gps/scheduled-reports');
const { FleetGps } = require('../dist/gps/gps.service');
const { GpsStream } = require('../dist/gps/gps-stream');

const fix = {
  deviceId: 123, latitude: 5.95, longitude: 80.54, valid: true, fixTime: '2026-12-01T10:00:00.000Z',
  speed: 10, course: 270, attributes: { ignition: false, totalDistance: 6000, batteryLevel: 'invalid', phone: 'redacted' },
};
const rejectsStatus = (operation, status) => assert.rejects(operation, (error) => error.getStatus?.() === status);

test('provider geofences use latitude first and close their map boundaries', () => {
  const circle = geofenceBoundary('CIRCLE (5.95 80.54, 50)');
  assert.equal(circle.length,65);
  assert.deepEqual(circle[0],circle.at(-1));
  assert.ok(Math.abs(circle[0][0] - 80.54) < 0.00001);
  assert.deepEqual(geofenceBoundary('POLYGON ((5 80, 5 81, 6 81, 5 80))')[1],[81,5]);
  assert.equal(geofenceBoundary('CIRCLE (100 80, 50)'),null);
});

test('provider positions normalize speed, ignition and sensor availability', () => {
  const [normalized] = positions([{ ...fix, geofenceIds: null, network:{ radioType:'lte',cellTowers:[{ cellId:7 }],wifiAccessPoints:[{ macAddress:'private' }] }, attributes:{ ...fix.attributes,io1:42 } }, { ...fix, valid: false }, { ...fix, latitude: 120 }]);
  assert.equal(normalized.speed, 18.52);
  assert.equal(normalized.heading, 270);
  assert.equal(normalized.ignition, false);
  assert.equal(normalized.sensors.totalDistance, 6000);
  assert.equal(normalized.sensors.phone, undefined);
  assert.equal(normalized.sensors.io1,42);
  assert.deepEqual(normalized.network,{ radioType:'lte',cellCount:1,wifiCount:1 });
  assert.equal(positions([{ ...fix, attributes: {} }])[0].ignition, null);
  const now = Date.parse(fix.fixTime) + 60_000;
  assert.equal(currentIgnition(normalized,'online',now),false);
  assert.equal(currentIgnition(normalized,'offline',now),null);
  assert.equal(currentIgnition({...normalized,valid:false},'online',now),null);
  assert.equal(currentIgnition({...normalized,at:new Date(now+180_000).toISOString()},'online',now),null);
  assert.equal(currentIgnition(normalized,'online',now+120_001),null);
});

test('route and summary queries use documented device and period filters and retain available reports', async () => {
  const provider = new WegaGps();
  const paths = [];
  const stop = { deviceId:123, startTime:'2026-12-01T10:10:00Z', endTime:'2026-12-01T10:30:00Z' };
  provider.get = async (path) => {
    paths.push(path);
    if (path.startsWith('/reports/route?')) return [fix, { ...fix, deviceId: 124 }, { ...fix, fixTime:'2026-12-01T09:00:00.000Z' }];
    if (path.startsWith('/reports/summary?')) return [{ deviceId:123, distance:1200, maximumSpeed:10 }];
    if (path.startsWith('/reports/stops?')) return [
      { ...stop, latitude:5.95, longitude:80.54 }, { ...stop, latitude:120, longitude:80.54 },
      { ...stop, lat:5.96, lon:80.55 }, { ...stop, latitude:0, longitude:0 },
    ];
    if (path.startsWith('/reports/events?')) throw Error('Permission denied');
    return [];
  };
  const start='2026-12-01T10:00:00.000Z';
  const end='2026-12-01T11:00:00.000Z';
  const report = await provider.report('123',start,end,true);
  assert.equal(report.points.length,1);
  assert.deepEqual(report.stops.map(({ lat, lon }) => [lat, lon]), [[5.95,80.54],[null,null],[5.96,80.55],[null,null]]);
  assert.equal(report.summary.distance,1200);
  assert.deepEqual(report.unavailable,['events']);
  for (const path of paths) {
    const query = new URL(path,'https://example.test').searchParams;
    assert.deepEqual([query.get('deviceId'),query.get('from'),query.get('to')],['123',start,end]);
  }
  provider.get = async (path) => {
    assert.deepEqual(new URL(path,'https://example.test').searchParams.getAll('id'),['10','11']);
    return [fix, { ...fix, valid:false }, { ...fix, valid:false, latitude:0, longitude:0 }];
  };
  const lastKnown = await provider.lastKnown(['10','11']);
  assert.equal(lastKnown[0].deviceId,'123');
  assert.deepEqual(lastKnown.map(({ valid }) => valid), [true,false]);
});

test('fleet activity uses summary, trips and stops and preserves partial provider results', async () => {
  const provider = new WegaGps();
  const paths = [];
  provider.get = async (path) => {
    paths.push(new URL(path, 'https://example.test').pathname);
    if (path.startsWith('/reports/summary?')) return [{ deviceId: 123, distance: 1400 }];
    if (path.startsWith('/reports/trips?')) throw Error('Unavailable');
    return [{ deviceId: 123, startTime:'2026-12-01T10:10:00Z', endTime:'2026-12-01T10:30:00Z' },
      { deviceId: 999, startTime:'2026-12-01T10:10:00Z', endTime:'2026-12-01T10:30:00Z' }];
  };
  const result = await provider.activity('123', '2026-12-01T10:00:00Z', '2026-12-01T11:00:00Z');
  assert.deepEqual(paths, ['/reports/summary', '/reports/trips', '/reports/stops']);
  assert.equal(result.summary.distance, 1400);
  assert.equal(result.trips, null);
  assert.equal(result.stops.length, 1);
  assert.equal(result.available, true);
});

test('provider geofence visits filter to the requested tracker and period', async () => {
  const provider = new WegaGps();
  const visit = { deviceId: 123, geofenceId: 9, startTime:'2026-12-01T10:15:00Z', endTime:'2026-12-01T10:25:00Z' };
  provider.get = async path => path === '/geofences'
    ? [{ id:9, name:'Fixture zone',area:'CIRCLE (5.95 80.54, 50)' }]
    : [visit, { ...visit, deviceId:999 }, { ...visit, startTime:'2026-12-02T10:15:00Z', endTime:'2026-12-02T10:25:00Z' }];
  assert.equal((await provider.zones())[0].boundary.length,65);
  assert.deepEqual(await provider.visits('123','2026-12-01T10:00:00Z','2026-12-01T11:00:00Z'),[
    { geofenceId:'9',startTime:visit.startTime,endTime:visit.endTime },
  ]);
});

test('stream opens a cookie-authenticated socket and stores only mapped fixes', { timeout: 8000 }, async () => {
  const server = new WebSocketServer({ host:'127.0.0.1',port:0 });
  await new Promise((resolve,reject) => server.once('listening',resolve).once('error',reject));
  const saved = [];
  let acceptedCookie;
  let stored;
  const persisted = new Promise((resolve) => { stored = resolve; });
  server.once('connection',(socket,request) => {
    acceptedCookie = request.headers.cookie;
    socket.send(JSON.stringify({ positions:[fix,{ ...fix,deviceId:999 }] }));
  });
  const stream = new GpsStream({ mysql:{ async execute(sql,args) {
    if (sql.startsWith('SELECT')) return [[{ device_id:'123' }]];
    if (sql.includes('SET last_position=')) {
      saved.push(JSON.parse(args[0]));
      stored();
    }
    return [[]];
  } } }, {
    enabled:true,
    async socketCredentials() { return { url:`ws://127.0.0.1:${server.address().port}`,cookie:'JSESSIONID=fixture' }; },
    async latest() { return []; },
    async listDevices() { return []; },
  });
  try {
    stream.onModuleInit();
    await persisted;
    assert.equal(acceptedCookie,'JSESSIONID=fixture');
    assert.deepEqual(saved.map((row) => row.deviceId),['123']);
    assert.equal(stream.state,'connected');
    assert.ok(stream.lastLiveUpdate);
  } finally {
    stream.onModuleDestroy();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('GPS enforces vehicle and lesson access and carries tracked mileage forward', async () => {
  const uri = new URL(process.env.GPS_TEST_DATABASE_URL);
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(uri.hostname));
  const schema = `gps_test_${randomUUID().replaceAll('-','')}`;
  const admin = await mysql.createConnection(uri.toString());
  let db;
  await admin.query(`CREATE DATABASE \`${schema}\``);
  try {
    uri.pathname = '/' + schema;
    db = mysql.createPool({ uri: uri.toString(), multipleStatements: true });
    for (const name of ['001_staff','002_registrations','006_fleet','009_practical_training','010_vehicle_handover','015_group_training','022_wegagps','025_pending_fleet_details','026_fleet_audit_details','027_gps_report_schedule','043_fleet_vehicle_archive','044_vehicle_branch_assignments','048_training_driving_periods']) {
      await db.query(await readFile(join(__dirname,'../migrations',name+'.sql'),'utf8'));
    }
    const [branch,otherBranch,ownerId,teacherId,vehicle,slot,booking] = Array.from({ length:7 },() => randomUUID());
    const owner = { id:ownerId,role:'owner',branchIds:[] };
    const teacher = { id:teacherId,role:'instructor',branchIds:[branch] };
    const desk = { ...teacher,role:'front_desk' };
    const outsider = { ...desk,branchIds:[otherBranch] };
    await db.execute('INSERT INTO branches (id,name) VALUES (?,?),(?,?)',[branch,'One',otherBranch,'Other']);
    await db.execute('INSERT INTO staff_accounts (id,email,display_name,role,password_hash) VALUES (?,?,?,?,?),(?,?,?,?,?)',
      [ownerId,'owner@example.test','Owner','owner','fixture',teacherId,'instructor@example.test','Teacher','instructor','fixture']);
    await db.execute(`INSERT INTO fleet_vehicles (id,branch_id,registration_plate,plate_key,make,model,vehicle_class,fuel_type,starting_odometer,created_by,created_at)
      VALUES (?,?,'FIXTURE','FIXTURE','Test','Test','A','Petrol',8000,?,UTC_TIMESTAMP())`,[vehicle,branch,ownerId]);
    const [insert] = await db.execute(`INSERT INTO learner_registrations (branch_id,request_id,request_hash,registered_on,full_name,vehicle_classes,application,created_by,created_at)
      VALUES (?,?,?,UTC_DATE(),'Fixture student','A','{}',?,UTC_TIMESTAMP())`,[branch,randomUUID(),'a'.repeat(64),ownerId]);
    const learnerId=String(insert.insertId);
    await db.execute('INSERT INTO training_slots (id,branch_id,instructor_id,starts_at) VALUES (?,?,?,UTC_TIMESTAMP()-INTERVAL 60 MINUTE)',[slot,branch,teacherId]);
    await db.execute(`INSERT INTO training_bookings (id,registration_id,class_code,slot_id,vehicle_id,booked_at,started_at,completed_at)
      VALUES (?,?,'A',?,?,UTC_TIMESTAMP()-INTERVAL 2 HOUR,UTC_TIMESTAMP()-INTERVAL 60 MINUTE,UTC_TIMESTAMP()-INTERVAL 30 MINUTE)`,
      [booking,learnerId,slot,vehicle]);
    const provider = { enabled:true, activity:async () => ({ available:true,summary:{ distance:1600 },trips:[{}],stops:[] }),
      report:async (_id,start,end,detailed) => ({
      points:positions([{ ...fix,id:66,fixTime:start },{ ...fix,fixTime:new Date(Date.parse(start)+30000).toISOString(),speed:0 },
        ...(!detailed?[{...fix,latitude:8.1,fixTime:new Date(Date.parse(start)-1000).toISOString(),speed:99},{...fix,latitude:8.1,fixTime:end,speed:99}]:[])]),
      summary:{ distance:1600,maxSpeed:12,averageSpeed:2 }, trips:[{ deviceId:'123',distance:-3 }], stops:[],
      events:[{ deviceId:'123', type:'ignitionOn', eventTime:start, positionId:'66' }], unavailable:[],
    }) };
    const stream = new GpsStream({ mysql:db },provider);
    const gps = new FleetGps({ mysql:db },provider,stream);
    await rejectsStatus(() => gps.trackers(desk),403);
    await rejectsStatus(() => gps.link(desk,vehicle,'123'),403);
    await gps.link(owner,vehicle,'123');
    await db.execute('UPDATE fleet_gps_assignments SET linked_at=UTC_TIMESTAMP()-INTERVAL 2 HOUR WHERE vehicle_id=?',[vehicle]);
    stream.enqueue(positions([fix, { ...fix, deviceId: 999 }]), [
      { id: '123', name: 'Linked tracker' }, { id: '999', name: 'Unlinked tracker' },
    ]);
    const unlinked = (await gps.fleet(owner)).unlinkedTrackers;
    assert.deepEqual(unlinked.map(({ id }) => id), ['999']);
    assert.ok(unlinked[0].position);
    assert.equal(unlinked[0].currentIgnition,null);
    assert.deepEqual((await gps.fleet(owner, branch)).unlinkedTrackers, []);
    assert.deepEqual((await gps.fleet(desk, branch)).unlinkedTrackers, []);
    const [latest] = positions([{ ...fix,fixTime:new Date(Date.now()-10000).toISOString() }]);
    await stream.persist({ ...latest,sensors:{ totalDistance:1000 } });
    await stream.persist({ ...latest,at:new Date(Date.now()-5000).toISOString(),sensors:{ totalDistance:2500 } });
    await stream.persist({ ...latest,sensors:{ totalDistance:60000 } });
    assert.equal((await gps.fleet(owner)).vehicles[0].odometer,8001.5);
    // A last reported ACC-on value is historical evidence, not a live ignition state.
    const onFix = { ...latest, ignition:true, sensors:{ ignition:true } };
    await db.execute('UPDATE fleet_gps_assignments SET last_position=?,device_status=? WHERE active_device=?',
      [JSON.stringify(onFix),'offline','123']);
    let observed = (await gps.fleet(owner)).vehicles[0];
    assert.equal(observed.position.ignition,true);
    assert.equal(observed.currentIgnition,null);
    await db.execute('UPDATE fleet_gps_assignments SET device_status=? WHERE active_device=?',['online','123']);
    observed = (await gps.fleet(owner)).vehicles[0];
    assert.equal(observed.currentIgnition,true);
    const staleFix = { ...onFix, at:new Date(Date.now()-300_000).toISOString() };
    await db.execute('UPDATE fleet_gps_assignments SET last_position=? WHERE active_device=?',[JSON.stringify(staleFix),'123']);
    observed = (await gps.fleet(owner)).vehicles[0];
    assert.equal(observed.stale,true);
    assert.equal(observed.position.ignition,true);
    assert.equal(observed.currentIgnition,null);
    const [heartbeat] = positions([{ ...fix, fixTime:staleFix.at, deviceTime:new Date().toISOString(),
      attributes:{ ignition:false } }]);
    stream.enqueue([heartbeat], []);
    observed = (await gps.fleet(owner)).vehicles[0];
    assert.equal(observed.stale,true);
    assert.equal(observed.currentIgnition,false);
    assert.equal(observed.position.ignition,false);
    await db.execute('UPDATE fleet_gps_assignments SET last_position=? WHERE active_device=?',[JSON.stringify(latest),'123']);

    const [registered] = await new FleetRepository({ mysql:db }).list(branch);
    assert.equal(registered.currentOdometer,8001.5);
    assert.equal(registered.odometerSource,'WegaGPS');
    assert.equal((await gps.fleet(desk)).vehicles[0].deviceId,undefined);
    assert.equal((await gps.fleet(outsider)).vehicles.length,0);
    await rejectsStatus(() => gps.fleet(outsider,branch),403);
    await rejectsStatus(() => gps.vehicleReport(outsider,vehicle,latest.at,new Date().toISOString()),404);
    const archive = await gps.lessons(teacher,branch);
    assert.equal(archive.items[0].id,booking);
    assert.equal((await gps.lessons(owner,undefined,booking)).items.length,0);
    await rejectsStatus(() => gps.lessonReport(booking,{ staff:desk }),403);
    await rejectsStatus(() => gps.lessonReport(booking,{ student:'999' }),403);
    assert.equal((await gps.lessonReport(booking,{ student:learnerId })).state,'unrecorded');
    const periodA=randomUUID(),periodB=randomUUID();
    await db.execute(`INSERT INTO training_driving_periods(id,booking_id,vehicle_id,topic,started_at,ended_at,recorded_by,ended_by)
      VALUES (?,?,?,'Reverse',UTC_TIMESTAMP()-INTERVAL 55 MINUTE,UTC_TIMESTAMP()-INTERVAL 50 MINUTE,?,?),
      (?,?,?,'U-turn',UTC_TIMESTAMP()-INTERVAL 45 MINUTE,UTC_TIMESTAMP()-INTERVAL 40 MINUTE,?,?)`,
      [periodA,booking,vehicle,teacherId,teacherId,periodB,booking,vehicle,teacherId,teacherId]);
    const report = await gps.lessonReport(booking,{ student:learnerId });
    assert.equal(report.distanceMeters,0);
    assert.equal(report.route.length,2);
    assert.equal(report.samples,4);
    assert.ok(report.route.flat().every(point=>point.lat!==8.1));
    assert.equal((await gps.lessonReport(booking,{student:learnerId},periodA)).route.length,1);
    assert.equal((await gps.lessonReport(booking,{student:learnerId},undefined,'Reverse')).route.length,1);
    await rejectsStatus(()=>gps.lessonReport(booking,{student:learnerId},undefined,'Unknown'),404);
    await rejectsStatus(()=>gps.lessonReport(booking,{student:learnerId},randomUUID()),404);
    assert.equal(report.minimumSpeed,0);
    assert.equal(report.maximumSpeed,10*1.852);
    assert.equal(report.events.length,0);
    const fleetReport = await gps.vehicleReport(owner,vehicle,new Date(Date.now()-3600000).toISOString(),new Date().toISOString());
    assert.equal(fleetReport.averageSpeed,2*1.852);
    assert.equal(fleetReport.maximumSpeed,12*1.852);
    assert.equal(fleetReport.providerMetricWarning,true);
    const activity = await gps.fleetActivity(owner,new Date(Date.now()-3600000).toISOString(),new Date().toISOString(),branch);
    assert.equal(activity.items[0].distanceMeters,1600);
    await rejectsStatus(() => gps.fleetActivity(desk,new Date(Date.now()-3600000).toISOString(),new Date().toISOString()),403);
    assert.equal(report.route[0].length,2);
    await rejectsStatus(() => gps.link(owner,vehicle,'124','999'),409);
    await gps.link(owner,vehicle,'124','123');
    const [[newAssignment]] = await db.execute('SELECT baseline_km FROM fleet_gps_assignments WHERE active_device=?',['124']);
    assert.equal(Number(newAssignment.baseline_km),8001.5);
    provider.listDevices = async () => [{ id: '124' }, { id: '999' }];
    const repository = new FleetRepository({ mysql: db });
    const excludedBranch=randomUUID();
    await db.execute('INSERT INTO branches(id,name) VALUES (?,?)',[excludedBranch,'Excluded branch']);
    const registration = { id: randomUUID(), plate: 'GPS-NEW', make: 'Fixture', model: 'Vehicle',
      vehicleClass: 'A', fuelType: 'Petrol', startingOdometer: 12500 };
    await rejectsStatus(() => gps.registerTracker(desk,branch,'999',registration,repository),403);
    await rejectsStatus(() => gps.registerTracker(owner,branch,'124',registration,repository),409);
    assert.ok(!(await repository.list(branch)).some(({ id }) => id === registration.id));
    assert.deepEqual(await gps.registerTracker(owner,null,'999',{...registration,branchIds:[branch,otherBranch]},repository),{ id:registration.id });
    const added = (await gps.fleet(owner)).vehicles.find(({ id }) => id === registration.id);
    assert.equal(added.deviceId,'999');
    assert.equal(added.startingOdometer,12500);
    assert.ok((await repository.list(branch)).some(item=>item.id===registration.id));
    assert.ok((await repository.list(otherBranch)).some(item=>item.id===registration.id));
    assert.ok(!(await repository.list(excludedBranch)).some(item=>item.id===registration.id));
    assert.ok((await gps.fleet(outsider,otherBranch)).vehicles.some(item=>item.id===registration.id));
    assert.ok(!(await gps.fleet({...desk,branchIds:[excludedBranch]})).vehicles.some(item=>item.id===registration.id));
    await rejectsStatus(()=>repository.history(excludedBranch,registration.id),404);
    provider.listDevices = async () => [{ id:'88',name:'IMPORT-88',status:'online' },
      { id:'89',name:'IMPORT-89' }, { id:'90',name:'IMPORT-89' }];
    provider.latest = async () => [{ ...latest,deviceId:'88' }];
    provider.lastKnown = async () => [];
    await rejectsStatus(() => gps.importVehicles(desk),403);
    assert.deepEqual(await gps.importVehicles(owner),{ created:2,linked:1,ambiguous:['IMPORT-89'] });
    assert.deepEqual(await gps.importVehicles(owner),{ created:0,linked:0,ambiguous:['IMPORT-89'] });
    const imported = (await repository.list(null)).find(({ plate }) => plate === 'IMPORT-88');
    assert.equal(imported.startingOdometer,null);
    assert.ok((await gps.fleet(owner)).vehicles.find(({ id }) => id === imported.id).position);
    assert.ok(!(await gps.fleet(desk)).vehicles.some(({ id }) => id === imported.id));
    await repository.edit(null,branch,owner.id,{ ...registration,id:imported.id,plate:imported.plate });
    assert.ok((await gps.fleet(desk)).vehicles.some(({ id }) => id === imported.id));
    const [[baseline]] = await db.execute('SELECT baseline_km FROM fleet_gps_assignments WHERE active_vehicle=?',[imported.id]);
    assert.equal(Number(baseline.baseline_km),12500);
    const audit = await gps.audit(owner);
    assert.ok(audit.items.some((entry) => entry.action === 'fleet.vehicle_details_updated' && entry.details.after.startingOdometer === 12500));
    assert.ok(audit.items.some((entry) => entry.details?.previousTracker === '123' && entry.details.tracker === '124'));
    await rejectsStatus(() => gps.audit(desk),403);
    provider.summary = async () => ({ distance:1600,engineHours:3600000 });
    const trend = await gps.trend(owner,new Date(Date.now()-3600000).toISOString(),new Date().toISOString(),branch);
    assert.ok(trend.items.some((day) => day.distanceMeters > 0));
    await rejectsStatus(() => gps.trend(desk,new Date(Date.now()-3600000).toISOString(),new Date().toISOString()),403);
    const scheduled = new GpsScheduledReports({ mysql:db },gps,{ enabled:false });
    await rejectsStatus(() => scheduled.update(desk,true),403);
    await scheduled.update(owner,true);
    await scheduled.run();
    await scheduled.run();
    const savedReports = await scheduled.read(owner);
    assert.equal(savedReports.enabled,true);
    assert.equal(savedReports.items.length,1);
    await scheduled.update(owner,false);
    assert.equal((await scheduled.read(owner)).items.length,1);
    // Deletion retains historical tracker assignments and prevents unintended re-import.
    await repository.remove(branch,imported.id,owner.id);
    await repository.remove(branch,imported.id,owner.id);
    assert.ok(!(await repository.list(branch)).some(({ id })=>id===imported.id));
    assert.ok(!(await gps.fleet(owner)).vehicles.some(({ id })=>id===imported.id));
    const [[archived]]=await db.execute('SELECT archived_at AS archived FROM fleet_vehicles WHERE id=?',[imported.id]);
    assert.ok(archived.archived);
    const [[oldLink]]=await db.execute('SELECT unlinked_at AS unlinked FROM fleet_gps_assignments WHERE vehicle_id=?',[imported.id]);
    assert.ok(oldLink.unlinked);
    await rejectsStatus(()=>gps.link(owner,imported.id,'999'),404);
    assert.equal((await gps.importVehicles(owner)).created,0);
    const replacement={...registration,id:randomUUID(),plate:imported.plate};
    await repository.create(branch,owner.id,replacement);
    assert.equal((await repository.list(branch)).filter(({plate})=>plate===imported.plate).length,1);
    assert.equal((await gps.audit(owner)).items.filter(item=>item.action==='fleet.vehicle_deleted').length,1);
    provider.enabled = false;
    assert.equal((await gps.lessonReport(booking,{ staff:owner })).state,'disabled');
    assert.deepEqual(await gps.trackers(owner),{ state:'disabled',items:[] });
  } finally {
    if (db) await db.end();
    await admin.query(`DROP DATABASE \`${schema}\``);
    await admin.end();
  }
});
