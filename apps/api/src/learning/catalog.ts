import sanitizeHtml from 'sanitize-html';
import { randomUUID } from 'node:crypto';
import { BadRequestException, Body, type CanActivate, ConflictException, Controller, type ExecutionContext, ForbiddenException, Get, Header, Injectable, NotFoundException, Param, Post, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { classCode } from '../pricing/contracts';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { media, questionCount, type Medium } from './content';

const title = z.string().trim().min(1).max(180);
const bodyText = z.string().trim().max(50_000);
const attachment = z.uuid().nullable();
export function canonicalYouTubeUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    const parts = url.pathname.split('/').filter(Boolean);
    const youtubeHosts = ['youtube.com','www.youtube.com','m.youtube.com'];
    let id: string | null | undefined;
    if (host === 'youtu.be' && parts.length === 1) id = parts[0];
    else if (youtubeHosts.includes(host) && url.pathname === '/watch') id = url.searchParams.get('v');
    else if ((youtubeHosts.includes(host) || host === 'www.youtube-nocookie.com') && parts.length === 2 && ['embed','shorts','live'].includes(parts[0])) id = parts[1];
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
  } catch { return null; }
}
export function sanitizeLearningHtml(value:string) {
  return sanitizeHtml(value,{
        allowedTags:['p','br','h1','h2','h3','h4','h5','h6','strong','b','em','i','u','s','del','sub','sup','ul','ol','li','blockquote','pre','code','hr','table','thead','tbody','tfoot','tr','th','td'],
        allowedAttributes:{ th:['colspan','rowspan'],td:['colspan','rowspan'],ol:['start'] },
  }).trim();
}
const videoFields = {
  videoId: attachment.optional(),
  youtubeUrl: z.string().trim().max(500).refine(value => canonicalYouTubeUrl(value) !== null, 'Enter a valid YouTube video link.').transform(value => canonicalYouTubeUrl(value)).nullable().optional(),
};
const sign = z.string().regex(/^[A-Za-z0-9_.-]{1,180}\.webp$/).nullable();
const cards = z.array(z.object({
  title, explanation:z.string().max(6000), sign,
}).strict()).max(400);
const dashboard = z.object({
  groups:z.array(title).max(40),
  signals:z.array(z.object({
    image:z.string().regex(/^[a-z0-9-]{1,150}$/),group:title,title,meaning:z.string().max(6000),
  }).strict()).max(400),
}).strict();

const question = z.object({
  question:z.string().trim().max(500),
  options:z.array(z.string().trim().max(250)).length(4),
  correct:z.number().int().min(0).max(3), explanation:z.string().trim().max(500), mediaId:attachment, sign:sign.optional(), ...videoFields,
}).strict();
const common = { title, medium:z.enum(media), published:z.boolean() };
const lesson = { body:bodyText.optional(), format:z.enum(['text','html']).optional(), mediaId:attachment.optional(), ...videoFields };
const vehicleClasses = z.array(classCode).max(30).refine(codes=>new Set(codes.map(code=>code.toUpperCase())).size===codes.length);

export const entryInput = z.discriminatedUnion('kind',[
  z.object({ ...common, kind:z.literal('category') }).strict(),
  z.object({ ...common, ...lesson, kind:z.literal('theory'), category:z.number().int().min(1).nullable(), layout:z.enum(['theory','instructions','signs']).optional(), cards:cards.optional(), classes:vehicleClasses.optional() }).strict(),
  z.object({ ...common, ...lesson, kind:z.literal('practical'), classes:vehicleClasses, lessonTopic:z.string().trim().min(1).max(180).nullable().optional(), dashboard:dashboard.optional() }).strict(),
  z.object({ ...common, kind:z.literal('exam'), questions:z.array(question).max(questionCount) }).strict(),
]);
export type LearningEntry = z.infer<typeof entryInput> & { id:number; revision:number; legacyNumber?:number };
export type AuthoredPaper = { title:string; questions:z.infer<typeof question>[] };
type CatalogRow = RowDataPacket & Pick<LearningEntry,'id'|'kind'|'title'|'medium'|'revision'|'published'> & { content: Record<string,unknown> };
const catalogId = z.coerce.number().int().min(1).max(4294967295);
const saveInput = z.object({ revision:z.number().int().positive(), entry:entryInput }).strict();
const columns = 'id,kind,medium,title,published,content,revision';
const unpack = (row: CatalogRow): LearningEntry => ({ ...(typeof row.content === 'string' ? JSON.parse(row.content) : row.content),id:row.id,kind:row.kind,
  title:row.title,medium:row.medium,published:Boolean(row.published),revision:Number(row.revision) }) as LearningEntry;

function entryVideoIds(entry: LearningEntry) {
  if (entry.kind === 'exam') return entry.questions.flatMap(({ videoId }) => videoId ? [videoId] : []);
  return 'videoId' in entry && entry.videoId ? [entry.videoId] : [];
}

export function entryAttachments(entry: LearningEntry) {
  const images = entry.kind === 'exam' ? entry.questions.flatMap(({ mediaId }) => mediaId ? [mediaId] : []) :
    'mediaId' in entry && entry.mediaId ? [entry.mediaId] : [];
  return [...images,...entryVideoIds(entry)];
}

export function streamLearningMedia(request:IncomingMessage,response:ServerResponse,asset:{mime:string;bytes:Buffer}) {
    response.setHeader('Content-Type',asset.mime);
    response.setHeader('Cache-Control','private, no-store');
    response.setHeader('Cross-Origin-Resource-Policy','same-site');
    response.setHeader('Accept-Ranges','bytes');
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0,asset.bytes.length-Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]),asset.bytes.length-1) : asset.bytes.length-1;
      if (start > end || !Number.isSafeInteger(start)) {
        response.statusCode = 416;
        response.setHeader('Content-Range',`bytes */${asset.bytes.length}`);
        response.end();
        return;
      }
      response.statusCode = 206;
      response.setHeader('Content-Range',`bytes ${start}-${end}/${asset.bytes.length}`);
      response.setHeader('Content-Length',end-start+1);
      response.end(asset.bytes.subarray(start,end+1));
      return;
    }
    response.setHeader('Content-Length',asset.bytes.length);
    response.end(asset.bytes);
}

@Injectable()
export class LearningCatalog {
  constructor(private readonly connections: Connections) {}

  async list(medium?: Medium, db:Pick<PoolConnection,'execute'> = this.connections.mysql) {
    const [rows] = await db.execute<CatalogRow[]>(
      `SELECT ${columns} FROM learning_catalog ${medium ? 'WHERE medium=? AND published=TRUE' : ''} ORDER BY id`,
      medium ? [medium] : []);
    return rows.map(unpack);
  }

  async get(id:number, db:Pick<PoolConnection,'execute'> = this.connections.mysql, lock=false) {
    const [[row]] = await db.execute<CatalogRow[]>(`SELECT ${columns} FROM learning_catalog WHERE id=?${lock ? ' FOR UPDATE' : ''}`, [id]);
    if (!row) throw new NotFoundException('Learning entry not found.');
    return unpack(row);
  }

  async save(entry: z.infer<typeof entryInput>, existing?: { id:number; revision:number }, transaction?: PoolConnection) {
    if ('format' in entry && entry.format === 'html' && entry.body) {
      const body = sanitizeLearningHtml(entry.body);
      if (entry.published && !body && !entry.mediaId && !entry.videoId && !entry.youtubeUrl) throw new BadRequestException('Add readable lesson content before publishing.');
      entry = { ...entry, body };
    }
    const { title,medium,kind,published,...content } = entry;
    if (published && ((entry.kind==='theory' && !entry.body && !entry.cards?.length && !entry.mediaId && !entry.videoId && !entry.youtubeUrl) || (entry.kind==='practical' && !entry.body && !entry.dashboard && !entry.mediaId && !entry.videoId && !entry.youtubeUrl))) throw new BadRequestException('Add lesson content before publishing.');
    if (entry.kind === 'practical' && published && !entry.classes.length && !entry.dashboard) {
      throw new BadRequestException('Select at least one vehicle class before publishing.');
    }
    if (entry.kind === 'practical' && entry.dashboard && entry.dashboard.signals.some(({ group }) => !entry.dashboard!.groups.includes(group))) {
      throw new BadRequestException('Assign each dashboard light to a listed category.');
    }
    if (entry.kind === 'exam' && published && (entry.questions.length !== questionCount ||
        entry.questions.some(({question,options}) => !question || options.some((option) => !option)))) {
      throw new BadRequestException('Complete all 40 questions and answer options before publishing.');
    }
    const db = transaction ?? await this.connections.mysql.getConnection();
    try {
      if (!transaction) await db.beginTransaction();
      if (entry.kind === 'theory' && entry.category != null) {
        const [[category]] = await db.execute<RowDataPacket[]>(
          "SELECT id FROM learning_catalog WHERE id=? AND kind='category' AND medium=? AND (published=TRUE OR ?=FALSE) LOCK IN SHARE MODE",
          [entry.category,medium,published]);
        if (!category) throw new BadRequestException('Select a category in this language and publish it before publishing the lesson.');
      }
      if ((entry.kind === 'theory' || entry.kind === 'practical') && entry.classes?.length) {
        const codes = entry.classes;
        const [classes] = await db.execute<(RowDataPacket & {code:string})[]>(
          `SELECT code FROM pricing_vehicle_classes WHERE code IN (${codes.map(() => '?').join(',')})`,codes);
        if (codes.some(code=>!classes.some(item=>item.code===code))) throw new BadRequestException('Select valid vehicle classes.');
      }
      const attachments = [...new Set(entryAttachments({ ...entry,id:0,revision:0 }))];
      if (attachments.length) {
        const [matches] = await db.execute<RowDataPacket[]>(
          `SELECT id,mime FROM learning_media WHERE id IN (${attachments.map(() => '?').join(',')})`,attachments);
        if (matches.length !== attachments.length) throw new BadRequestException('Upload the missing attachments again.');
        const videoIds = entryVideoIds({ ...entry,id:0,revision:0 });
        if (matches.some(asset => videoIds.includes(asset.id) && !String(asset.mime).startsWith('video/'))) throw new BadRequestException('Upload an MP4 or WebM video.');
      }
      let legacyNumber: number | undefined;
      let previousTheoryClasses: string[] | undefined;
      if (existing) {
        const [[current]] = await db.execute<CatalogRow[]>(`SELECT ${columns} FROM learning_catalog WHERE id=? FOR UPDATE`,[existing.id]);
        if (!current || Number(current.revision)!==existing.revision || current.kind!==kind) {
          throw new ConflictException('This entry changed. Reload it before saving.');
        }
        if (current.medium !== medium) {
          const [[linked]] = await db.execute<RowDataPacket[]>('SELECT source_id FROM learning_translation_links WHERE source_id=? OR target_id=? LIMIT 1',[existing.id,existing.id]);
          if (linked) throw new BadRequestException('Keep the original language for linked translations.');
        }
        const currentEntry = unpack(current);
        legacyNumber = currentEntry.legacyNumber;
        if (entry.kind==='theory' && entry.classes===undefined && currentEntry.kind==='theory') previousTheoryClasses = currentEntry.classes;
        if ((legacyNumber !== undefined || (kind==='practical' && 'dashboard' in currentEntry)) && current.medium !== medium) {
          throw new BadRequestException('Keep the original language for imported materials.');
        }
      }
      const payload = JSON.stringify({ ...content,...(previousTheoryClasses !== undefined && { classes:previousTheoryClasses }),...(legacyNumber !== undefined && { legacyNumber }) });
      let result: ResultSetHeader;
      if (existing) {
        const [update] = await db.execute<ResultSetHeader>(
          'UPDATE learning_catalog SET medium=?,title=?,published=?,content=?,revision=revision+1 WHERE id=? AND revision=? AND kind=?',
          [medium,title,published,payload,existing.id,existing.revision,kind]);
        if (!update.affectedRows) throw new ConflictException('This entry changed. Reload it before saving.');
        result = update;
      } else {
        [result] = await db.execute<ResultSetHeader>(
          'INSERT INTO learning_catalog (kind,medium,title,published,content) VALUES (?,?,?,?,?)',[kind,medium,title,published,payload]);
      }
      if (!transaction) await db.commit();
      return { ...entry,...(previousTheoryClasses !== undefined && { classes:previousTheoryClasses }),legacyNumber,id:existing?.id ?? result.insertId,revision:existing ? existing.revision+1 : 1 };
    } catch (error) { if (!transaction) await db.rollback(); throw error; }
    finally { if (!transaction) db.release(); }
  }

  async remove(id:number, revision:number) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [[entry]] = await db.execute<CatalogRow[]>(
        'SELECT kind FROM learning_catalog WHERE id=? AND revision=? FOR UPDATE',[id,revision]);
      if (!entry) throw new ConflictException('This entry changed. Reload it before deleting.');
      if (entry.kind === 'category') {
        await db.execute(
          `UPDATE learning_catalog SET content=JSON_SET(content,'$.category',CAST('null' AS JSON)),revision=revision+1
           WHERE kind='theory' AND JSON_EXTRACT(content,'$.category')=CAST(? AS UNSIGNED)`,[id]);
      }
      // A topic survives deletion of its original language. Promote the oldest remaining version.
      const [versions] = await db.execute<(RowDataPacket & { targetId:number; medium:Medium })[]>(
        'SELECT target_id AS targetId,medium FROM learning_translation_links WHERE source_id=? ORDER BY target_id FOR UPDATE',[id]);
      if (versions.length) {
        await db.execute('DELETE FROM learning_translation_links WHERE source_id=?',[id]);
        const [anchor,...remaining] = versions;
        for (const version of remaining) {
          await db.execute('INSERT INTO learning_translation_links (source_id,target_id,medium) VALUES (?,?,?)',[anchor.targetId,version.targetId,version.medium]);
        }
      }
      await db.execute('DELETE FROM learning_catalog WHERE id=?',[id]);
      await db.commit();
    } catch (error) { await db.rollback(); throw error; }
    finally { db.release(); }
  }

  async upload(file?: { buffer:Buffer }) {
    const bytes = file?.buffer;
    if (!bytes || bytes.length < 12) throw new BadRequestException('Select a PNG, JPEG, WebP, MP4 or WebM file.');
    const mime =
      bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'image/png' :
      bytes.subarray(0,3).equals(Buffer.from([255,216,255])) ? 'image/jpeg' :
      bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP' ? 'image/webp' :
      bytes.toString('ascii',4,8)==='ftyp' ? 'video/mp4' :
      bytes.subarray(0,4).equals(Buffer.from([26,69,223,163])) ? 'video/webm' : null;
    if (!mime) throw new BadRequestException('Select a PNG, JPEG, WebP, MP4 or WebM file.');
    const id = randomUUID();
    await this.connections.mysql.execute('INSERT INTO learning_media (id,mime,bytes) VALUES (?,?,?)',[id,mime,bytes]);
    return { id };
  }

  async attachment(id:string) {
    const [[asset]] = await this.connections.mysql.execute<(RowDataPacket & { mime:string; bytes:Buffer })[]>(
      'SELECT mime,bytes FROM learning_media WHERE id=?',[id]);
    if (!asset) throw new NotFoundException('Attachment not found.');
    return asset;
  }
}

@Injectable()
export class LearningUploadGuard implements CanActivate {
  constructor(private readonly auth:StaffAuth) {}

  async canActivate(context:ExecutionContext) {
    const req = context.switchToHttp().getRequest<IncomingMessage>();
    verifyOrigin(req);
    if ((await this.auth.getIdentity(sessionToken(req))).role !== 'owner') {
      throw new ForbiddenException('Only the owner can upload learning attachments.');
    }
    return true;
  }
}

@Controller('staff/learning-catalog')
export class LearningCatalogController {
  constructor(private readonly catalog:LearningCatalog,private readonly auth:StaffAuth) {}

  private async authorize(req:IncomingMessage) {
    if ((await this.auth.getIdentity(sessionToken(req))).role !== 'owner') {
      throw new ForbiddenException('Only the owner can manage learning materials.');
    }
  }

  @Get()
  @Header('Cache-Control','no-store')
  async list(@Req() req:IncomingMessage) {
    await this.authorize(req);
    return this.catalog.list();
  }

  @Post('preview')
  @Header('Cache-Control','no-store')
  async preview(@Req() req:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(req);
    await this.authorize(req);
    const {html,youtubeUrls}=parse(z.object({html:z.string().max(50_000).optional(),youtubeUrls:z.array(z.string().max(500)).max(41)}).strict(),body);
    return {html:html===undefined ? undefined : sanitizeLearningHtml(html),youtubeUrls:youtubeUrls.map(canonicalYouTubeUrl)};
  }

  @Get('media/:id')
  async previewMedia(@Req() req:IncomingMessage,@Param('id') id:string,@Res() response:ServerResponse) {
    await this.authorize(req);
    streamLearningMedia(req,response,await this.catalog.attachment(parse(z.uuid(),id)));
  }

  @Post()
  async create(@Req() req:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(req);
    await this.authorize(req);
    return this.catalog.save(parse(entryInput,body));
  }

  @Post(':id/update')
  async update(@Req() req:IncomingMessage,@Param('id') id:string,@Body() body:unknown) {
    verifyOrigin(req);
    await this.authorize(req);
    const { entry,revision } = parse(saveInput,body);
    return this.catalog.save(entry,{ id:parse(catalogId,id),revision });
  }

  @Post(':id/delete')
  async remove(@Req() req:IncomingMessage,@Param('id') id:string,@Body() body:unknown) {
    verifyOrigin(req);
    await this.authorize(req);
    return this.catalog.remove(parse(catalogId,id),parse(z.object({ revision:z.number().int().positive() }).strict(),body).revision);
  }

  @Post('media')
  @UseGuards(LearningUploadGuard)
  @UseInterceptors(FileInterceptor('file',{ limits:{ fileSize:10*1024*1024, files:1, fields:0 } }))
  async upload(@UploadedFile() file?:{ buffer:Buffer }) {
    return this.catalog.upload(file);
  }
}
