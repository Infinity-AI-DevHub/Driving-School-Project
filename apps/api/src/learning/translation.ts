import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, Injectable, Logger, Post, Req, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { IncomingMessage } from 'node:http';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { entryInput, LearningCatalog } from './catalog';
import { media, type Medium } from './content';

const jobInput = z.object({ id:z.number().int().positive().max(4294967295), revision:z.number().int().positive() }).strict();
const linkInput = z.object({ source:jobInput,target:jobInput }).strict();
type Job = RowDataPacket & { sourceId:number; revision:number; status:'queued'|'running'|'completed'|'failed'; error:string|null };
type Link = RowDataPacket & { sourceId:number; targetId:number; medium:Medium };
const jobColumns = 'source_id AS sourceId,source_revision AS revision,status,error_message AS error';
const lockName = "CONCAT('learning-translation-',LEFT(SHA2(DATABASE(),256),32))";
const maxRuntime = 30 * 60 * 1000;

@Injectable()
export class LearningTranslation implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LearningTranslation.name);
  private readonly python = process.env.LEARNING_TRANSLATION_PYTHON;
  private readonly model = process.env.LEARNING_TRANSLATION_MODEL;
  private readonly script = resolve(__dirname,'../../translation/translate.py');
  private timer?: ReturnType<typeof setInterval>;
  private active = false;
  private stopped = false;
  private child?: ChildProcess;

  constructor(private readonly connections:Connections, private readonly catalog:LearningCatalog) {}

  get enabled() { return Boolean(this.python && this.model && existsSync(this.python) && existsSync(resolve(this.model,'model.bin')) && existsSync(resolve(this.model,'sentencepiece.bpe.model'))); }

  onModuleInit() {
    if (this.enabled) this.timer = setInterval(() => void this.run(), 5000).unref();
  }

  onModuleDestroy() {
    this.stopped = true;
    clearInterval(this.timer);
    this.child?.kill('SIGKILL');
  }

  async status() {
    const [jobs] = await this.connections.mysql.execute<Job[]>(`SELECT ${jobColumns} FROM learning_translation_jobs`);
    const [links] = await this.connections.mysql.execute<Link[]>('SELECT source_id AS sourceId,target_id AS targetId,medium FROM learning_translation_links');
    return { enabled:this.enabled,jobs,links };
  }

  async create(entry:z.infer<typeof entryInput>, actor:string) {
    if (!this.enabled) throw new BadRequestException('Translation is unavailable. Check the server setup.');
    const db=await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const saved=await this.catalog.save(entry,undefined,db);
      await db.execute("INSERT INTO learning_translation_jobs (source_id,source_revision,status,requested_by) VALUES (?,?,'queued',?)",[saved.id,saved.revision,actor]);
      await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,'learning.translation_queued',?,UTC_TIMESTAMP())",[actor,String(saved.id)]);
      await db.commit();
      void this.run();
      return saved;
    } catch (error) { await db.rollback(); throw error; }
    finally { db.release(); }
  }

  async linkExisting(input:z.infer<typeof linkInput>, actor:string) {
    const {source,target}=input;
    if (source.id===target.id) throw new BadRequestException('Select another language version.');
    const db=await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const ids=[source.id,target.id].sort((a,b)=>a-b);
      const first=await this.catalog.get(ids[0],db,true);
      const second=await this.catalog.get(ids[1],db,true);
      const original=first.id===source.id ? first : second;
      const version=first.id===target.id ? first : second;
      if (original.revision!==source.revision || version.revision!==target.revision) throw new BadRequestException('Save the latest learning entry before translating.');
      if (original.kind!==version.kind || original.medium===version.medium) throw new BadRequestException('Select another language version.');
      const [links]=await db.execute<Link[]>(`SELECT source_id AS sourceId,target_id AS targetId,medium FROM learning_translation_links
        WHERE source_id IN (?,?) OR target_id IN (?,?) FOR UPDATE`,[source.id,target.id,source.id,target.id]);
      if (links.some(link=>link.targetId===source.id || link.sourceId===target.id || link.targetId===target.id || (link.sourceId===source.id && link.medium===version.medium))) {
        throw new BadRequestException('This language version is already linked to a topic.');
      }
      const [active]=await db.execute<Job[]>(`SELECT source_id AS sourceId FROM learning_translation_jobs WHERE source_id IN (?,?) AND status IN ('queued','running') FOR UPDATE`,[source.id,target.id]);
      if (active.length) throw new BadRequestException('Wait for translation to finish before linking versions.');
      await db.execute('INSERT INTO learning_translation_links (source_id,target_id,medium) VALUES (?,?,?)',[source.id,target.id,version.medium]);
      await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at,details) VALUES (?,'learning.translation_linked',?,UTC_TIMESTAMP(),?)",[actor,String(source.id),JSON.stringify({targetId:target.id,medium:version.medium})]);
      await db.commit();
      return {sourceId:source.id,targetId:target.id,medium:version.medium};
    } catch (error) { await db.rollback(); throw error; }
    finally { db.release(); }
  }

  async queue(id:number, revision:number, actor:string) {
    if (!this.enabled) throw new BadRequestException('Translation is unavailable. Check the server setup.');
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const source = await this.catalog.get(id,db,true);
      if (source.revision !== revision) throw new BadRequestException('Save the latest learning entry before translating.');
      const [[target]] = await db.execute<Link[]>('SELECT source_id AS sourceId FROM learning_translation_links WHERE target_id=?',[id]);
      if (target) throw new BadRequestException('Generate translations from the original learning entry.');
      const [[job]] = await db.execute<Job[]>(`SELECT ${jobColumns} FROM learning_translation_jobs WHERE source_id=? FOR UPDATE`,[id]);
      if (!job || !['queued','running'].includes(job.status)) {
        await db.execute(`INSERT INTO learning_translation_jobs (source_id,source_revision,status,requested_by) VALUES (?,?,'queued',?)
          ON DUPLICATE KEY UPDATE source_revision=VALUES(source_revision),status='queued',error_message=NULL,requested_by=VALUES(requested_by)`,[id,revision,actor]);
        await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,'learning.translation_queued',?,UTC_TIMESTAMP())",[actor,String(id)]);
      }
      await db.commit();
    } catch (error) { await db.rollback(); throw error; }
    finally { db.release(); }
    void this.run();
    return { queued:true };
  }

  private async run() {
    if (this.active || this.stopped || !this.enabled) return;
    this.active = true;
    let db:PoolConnection|undefined;
    let locked=false;
    let job:Job|undefined;
    try {
      db = await this.connections.mysql.getConnection();
      const [[lock]] = await db.query<RowDataPacket[]>(`SELECT GET_LOCK(${lockName},0) AS acquired`);
      locked = Number(lock.acquired)===1;
      if (!locked) return;
      const [[next]] = await db.execute<Job[]>(`SELECT ${jobColumns} FROM learning_translation_jobs WHERE status IN ('queued','running') ORDER BY updated_at LIMIT 1`);
      if (!next) return;
      job=next;
      await db.execute("UPDATE learning_translation_jobs SET status='running' WHERE source_id=?",[job.sourceId]);
      const { id,revision,legacyNumber,...entry } = await this.catalog.get(job.sourceId,db);
      if (revision!==Number(job.revision)) throw new BadRequestException('The original changed. Generate translations again.');
      void legacyNumber;
      const source = entryInput.parse(entry);
      const [existing] = await db.execute<Link[]>('SELECT medium FROM learning_translation_links WHERE source_id=?',[id]);
      const targets=media.filter(medium => medium!==source.medium && !existing.some(link => link.medium===medium));
      const translated=targets.length ? await this.translate(source,targets) : [];
      await db.beginTransaction();
      const current=await this.catalog.get(id,db,true);
      if (current.revision!==revision) throw new BadRequestException('The original changed. Generate translations again.');
      for (const [index,result] of translated.entries()) {
        let draft=entryInput.parse(result);
        if (draft.kind!==source.kind || draft.medium!==targets[index] || draft.published) throw new Error('Unexpected translation output');
        if (draft.kind==='theory') {
          const categoryId=draft.category;
          let translatedCategory:number|null=null;
          if (categoryId) {
            const [[parent]]=await db.execute<Link[]>('SELECT source_id AS sourceId FROM learning_translation_links WHERE target_id=?',[categoryId]);
            const root=parent?.sourceId ?? categoryId;
            const [[category]]=await db.execute<Link[]>(`SELECT c.id AS targetId FROM learning_catalog c
              WHERE c.kind='category' AND c.medium=? AND (c.id=? OR c.id IN (SELECT target_id FROM learning_translation_links WHERE source_id=?))`,[draft.medium,root,root]);
            translatedCategory=category?.targetId ?? null;
          }
          draft={...draft,category:translatedCategory,classes:source.kind==='theory' ? source.classes : undefined};
        }
        if (draft.kind==='practical' && source.kind==='practical') draft={...draft,classes:source.classes};
        const saved=await this.catalog.save(draft,undefined,db);
        await db.execute('INSERT INTO learning_translation_links (source_id,target_id,medium) VALUES (?,?,?)',[id,saved.id,draft.medium]);
      }
      await db.execute("UPDATE learning_translation_jobs SET status='completed',error_message=NULL WHERE source_id=?",[id]);
      await db.commit();
    } catch (error) {
      if (db && job && !this.stopped) {
        await db.rollback().catch(() => undefined);
        const message=error instanceof BadRequestException ? error.message : 'Translation failed. Check the server setup or shorten the material and retry.';
        await db.execute("UPDATE learning_translation_jobs SET status='failed',error_message=? WHERE source_id=?",[message.slice(0,250),job.sourceId]).catch(() => undefined);
      }
      this.logger.warn('Learning translation job could not be completed.');
    } finally {
      if (db) {
        if (locked) await db.query(`SELECT RELEASE_LOCK(${lockName})`).catch(() => undefined);
        db.release();
      }
      this.active=false;
    }
  }

  private translate(entry:z.infer<typeof entryInput>,targets:Medium[]):Promise<unknown[]> {
    return new Promise((resolveResult,reject) => {
      const child=spawn(this.python!,[this.script,'--model',this.model!],{ env:{PATH:process.env.PATH,OMP_NUM_THREADS:'2',OPENBLAS_NUM_THREADS:'1',MKL_NUM_THREADS:'1',PYTHONUTF8:'1'},stdio:['pipe','pipe','pipe'] });
      this.child=child;
      const parts:Buffer[]=[];
      let bytes=0;
      const timeout=setTimeout(() => child.kill('SIGKILL'),maxRuntime);
      child.stdout.on('data',(part:Buffer) => {
        bytes+=part.length;
        if (bytes>4*1024*1024) child.kill('SIGKILL'); else parts.push(part);
      });
      child.stderr.resume(); // Model diagnostics must not log lesson text.
      child.stdin.on('error',() => child.kill('SIGKILL'));
      child.on('error',reject);
      child.on('close',(code) => {
        clearTimeout(timeout);
        this.child=undefined;
        if (code!==0 || bytes>4*1024*1024) { reject(new Error('Translation process failed')); return; }
        try {
          const result:unknown=JSON.parse(Buffer.concat(parts).toString('utf8'));
          if (!Array.isArray(result) || result.length!==targets.length) throw new Error('Invalid translation response');
          resolveResult(result);
        } catch (error) { reject(error); }
      });
      child.stdin.end(JSON.stringify({ entry,targets }));
    });
  }
}

@Controller('staff/learning-translations')
export class LearningTranslationController {
  constructor(private readonly translation:LearningTranslation,private readonly auth:StaffAuth) {}
  private async owner(req:IncomingMessage) {
    const actor=await this.auth.getIdentity(sessionToken(req));
    if (actor.role!=='owner') throw new ForbiddenException('Only the owner can manage learning materials.');
    return actor;
  }
  @Get()
  @Header('Cache-Control','no-store')
  async status(@Req() req:IncomingMessage) {
    await this.owner(req);
    return this.translation.status();
  }
  @Post('link')
  async link(@Req() req:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(req);
    const actor=await this.owner(req);
    return this.translation.linkExisting(parse(linkInput,body),actor.id);
  }
  @Post('create')
  async create(@Req() req:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(req);
    const actor=await this.owner(req);
    return this.translation.create(parse(entryInput,body),actor.id);
  }
  @Post()
  async queue(@Req() req:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(req);
    const actor=await this.owner(req);
    const {id,revision}=parse(jobInput,body);
    return this.translation.queue(id,revision,actor.id);
  }
}
