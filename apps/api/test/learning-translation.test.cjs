const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFile, readdir } = require('node:fs/promises');
const { join } = require('node:path');
const { test } = require('node:test');
const mysql = require('mysql2/promise');
const { LearningCatalog, LearningCatalogController, sanitizeLearningHtml } = require('../dist/learning/catalog');
const { LearningTranslation, LearningTranslationController } = require('../dist/learning/translation');

const waitForJob = async (service, id, status) => {
  for (let attempt = 0; attempt < 200; attempt++) {
    const result = await service.status();
    if (result.jobs.find(job => job.sourceId === id)?.status === status) return result;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  assert.fail(`Job ${id} did not reach ${status}`);
};

test('owner translations generate linked drafts atomically, preserve edits and retry failures', async () => {
  const uri = process.env.TRAINING_TEST_DATABASE_URL;
  assert.ok(uri, 'Configure a disposable database with TRAINING_TEST_DATABASE_URL.');
  const url = new URL(uri);
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
  const schema = `translation_test_${randomUUID().replaceAll('-', '')}`;
  const admin = await mysql.createConnection(uri);
  let db;
  let service;
  try {
    await admin.query(`CREATE DATABASE \`${schema}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
    url.pathname = '/' + schema;
    db = mysql.createPool({uri:url.toString(),multipleStatements:true});
    const migrations = join(__dirname,'../migrations');
    for (const filename of (await readdir(migrations)).filter(name => /^\d+_.*\.sql$/.test(name)).sort()) {
      const before=filename.startsWith('046_') ? (await db.query('SELECT * FROM learning_catalog ORDER BY id'))[0] : null;
      await db.query(await readFile(join(migrations,filename),'utf8'));
      if (before) assert.deepEqual((await db.query('SELECT * FROM learning_catalog ORDER BY id'))[0],before);
    }
    const owner = randomUUID();
    await db.execute('INSERT INTO staff_accounts (id,email,display_name,role,password_hash) VALUES (?,?,?,?,?)',[owner,'translation@example.test','Owner','owner','fixture']);
    const catalog = new LearningCatalog({mysql:db});
    service = new LearningTranslation({mysql:db},catalog);
    Object.defineProperty(service,'enabled',{value:true});
    const seeded=(await service.status()).links;
    assert.equal(seeded.length,46);
    assert.deepEqual(seeded.filter(link=>link.sourceId===102).map(link=>link.targetId).sort(),[302,502]);
    assert.deepEqual(seeded.filter(link=>link.sourceId===113).map(link=>link.targetId).sort(),[313,513]);
    assert.deepEqual(seeded.filter(link=>link.sourceId===201).map(link=>link.targetId).sort(),[401,601]);
    const {groupTopics}=await import('../../web/features/learning-admin/topic-groups.ts');
    const groups=groupTopics(await catalog.list(),seeded);
    assert.equal(groups.length,24);
    assert.equal(groups.filter(group=>group.versions.length===3).length,23);
    assert.equal(groups.find(group=>group.root.id===900).versions.length,1);
    assert.equal(sanitizeLearningHtml('<p onclick="alert(1)"><strong>Safe</strong><script>alert(1)</script></p>'),'<p><strong>Safe</strong></p>');
    const deniedPreview=new LearningCatalogController(catalog,{getIdentity:async()=>({id:owner,role:'instructor'})});
    await assert.rejects(deniedPreview.preview({headers:{origin:'http://localhost:3000'}},{html:'<p>Test</p>',youtubeUrls:[]}),error=>error.getStatus()===403);
    const calls=[];
    service.translate = async (source, targets) => {
      calls.push(targets);
      return targets.map(medium => ({...source,medium,title:`${medium} ${source.title}`,published:false}));
    };
    const unauthorized = new LearningTranslationController(service,{getIdentity:async () => ({id:owner,role:'instructor'})});
    await assert.rejects(unauthorized.status({headers:{}}),error => error.getStatus()===403);
    const category=await service.create({kind:'category',title:'Signs',medium:'si',published:true},owner);
    await waitForJob(service,category.id,'completed');
    const lesson={kind:'theory',title:'Signs lesson',medium:'si',published:true,format:'html',body:'<p><strong>Stop</strong> here.</p>',category:category.id,mediaId:null};
    const source=await service.create(lesson,owner);
    const status=await waitForJob(service,source.id,'completed');
    const linked=status.links.filter(link => link.sourceId===source.id);
    assert.deepEqual(linked.map(link=>link.medium).sort(),['en','ta']);
    for (const link of linked) {
      const draft=await catalog.get(link.targetId);
      assert.equal(draft.published,false);
      assert.equal(draft.body,lesson.body);
      assert.equal(draft.category,status.links.find(row=>row.sourceId===category.id && row.medium===link.medium).targetId);
    }
    const target=await catalog.get(linked[0].targetId);
    const {id,revision,legacyNumber,...payload}=target;
    await catalog.save({...payload,title:'Human reviewed'}, {id,revision});
    await service.queue(source.id,source.revision,owner);
    await waitForJob(service,source.id,'completed');
    assert.equal((await catalog.get(id)).title,'Human reviewed');
    assert.equal(calls.length,2);
    await assert.rejects(service.queue(id,revision+1,owner),error => error.getStatus()===400);
    await assert.rejects(service.queue(source.id,99,owner),error => error.getStatus()===400);
    service.translate=async (entry,targets)=>targets.map((medium,index)=>({...entry,medium,published:false,title:index===0?'valid':''}));
    const failed=await service.create({kind:'category',title:'Retry',medium:'en',published:false},owner);
    const failure=await waitForJob(service,failed.id,'failed');
    assert.equal(failure.links.filter(link=>link.sourceId===failed.id).length,0);
    assert.equal((await catalog.list()).filter(item=>item.title==='valid').length,0);
    service.translate=async (entry,targets)=>targets.map(medium=>({...entry,medium,published:false,title:`${medium} retry`}));
    await service.queue(failed.id,failed.revision,owner);
    const retried=await waitForJob(service,failed.id,'completed');
    assert.equal(retried.links.filter(link=>link.sourceId===failed.id).length,2);
    const manualSource=await catalog.save({kind:'theory',title:'Manual source',medium:'en',published:false,category:null,body:'Original',format:'text'});
    const manualVersion=await catalog.save({kind:'theory',title:'Manual translation',medium:'si',published:true,category:null,body:'Already reviewed',format:'text'});
    await service.linkExisting({source:{id:manualSource.id,revision:1},target:{id:manualVersion.id,revision:1}},owner);
    await assert.rejects(service.linkExisting({source:{id:manualSource.id,revision:1},target:{id:manualVersion.id,revision:1}},owner),error=>error.getStatus()===400);
    await service.queue(manualSource.id,1,owner);
    const completed=await waitForJob(service,manualSource.id,'completed');
    const manualLinks=completed.links.filter(link=>link.sourceId===manualSource.id);
    assert.equal(manualLinks.length,2);
    assert.equal((await catalog.get(manualVersion.id)).body,'Already reviewed');
    const tamil=manualLinks.find(link=>link.medium==='ta').targetId;
    await catalog.remove(manualSource.id,1);
    const surviving=(await service.status()).links.find(link=>link.sourceId===manualVersion.id);
    assert.equal(surviving.targetId,tamil);
    assert.equal(surviving.medium,'ta');

  } finally {
    service?.onModuleDestroy();
    if (db) await db.end();
    await admin.query(`DROP DATABASE IF EXISTS \`${schema}\``);
    await admin.end();
  }
});
