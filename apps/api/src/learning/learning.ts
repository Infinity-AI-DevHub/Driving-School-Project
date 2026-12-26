import { LearningTranslation, LearningTranslationController } from './translation';
import { StaffModule } from '../staff/staff.module';
import { entryAttachments, LearningCatalog, LearningCatalogController, LearningUploadGuard, type LearningEntry, type AuthoredPaper } from './catalog';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, Module, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { examMinutes, media, passMark, questionCount, type Medium } from './content';

type Mode = 'study' | 'awaiting_retest' | 'passed';
type Attempt = RowDataPacket & {
  id: string; paperNumber: number; medium: Medium; expiresAt: string;
  authoredPaper: AuthoredPaper | null; answers: Record<string, number>; submittedAt: string | null; score: number | null; expired: number;
};
type Exam = { date: string; result: string };
type Access = { medium: Medium; mode: Mode };
type Sql = Pick<PoolConnection, 'execute'>;

export const numberSchema = z.number().int().min(1).max(4294967295);
export const lectureSchema = z.object({ id: z.number().int().min(1).max(4294967295), read: z.boolean().default(false) }).strict();
export const answerSchema = z.object({
  question: z.number().int().min(0).max(questionCount - 1), choice: z.number().int().min(0).max(3),
}).strict();
export const bookingSchema = z.object({ date: z.iso.date() }).strict();

const timestamp = (field: string) => `DATE_FORMAT(${field}, '%Y-%m-%dT%H:%i:%sZ')`;
const attemptColumns = `id, paper_number AS paperNumber, medium, ${timestamp('expires_at')} AS expiresAt,
  authored_paper AS authoredPaper, answers, ${timestamp('submitted_at')} AS submittedAt, score, expires_at <= UTC_TIMESTAMP() AS expired`;
const localDate = () => new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Colombo' }).format(new Date());

@Injectable()
export class LearningService {
  constructor(private readonly connections: Connections, private readonly catalog:LearningCatalog = new LearningCatalog(connections)) {}

  async access(id: string, db: Sql = this.connections.mysql): Promise<Access> {
    type Row = RowDataPacket & { medium: string | null; written: Exam[] | null; retestOn: string | null };
    const [rows] = await db.execute<Row[]>(
      `SELECT JSON_UNQUOTE(JSON_EXTRACT(r.application, '$.theoryMedium')) AS medium,
        (SELECT JSON_EXTRACT(d.details, '$.written') FROM learner_dmt_revisions d
         WHERE d.registration_id = r.id ORDER BY d.revision DESC LIMIT 1) AS written,
        (SELECT NULLIF(JSON_UNQUOTE(JSON_EXTRACT(d.details, '$.retestOn')), 'null') FROM learner_dmt_revisions d
         WHERE d.registration_id = r.id ORDER BY d.revision DESC LIMIT 1) AS retestOn
       FROM learner_registrations r WHERE r.id = CAST(? AS UNSIGNED)`, [id],
    );
    const row = rows[0];
    if (!row) throw new NotFoundException('Registration not found');
    const medium = media.find((value) => value === row.medium) ?? 'en';
    const entries: Exam[] = typeof row.written === 'string' ? JSON.parse(row.written) : row.written ?? [];
    if (entries.some(({result,date}) => result === 'Passed' && date <= localDate())) return { medium, mode: 'passed' };
    const failure = entries.filter(({ result }) => result === 'Failed' || result === 'Absent').at(-1);
    const retryScheduled = failure && (entries.some(({ result, date }) => result === 'Scheduled' && date > failure.date) || Boolean(row.retestOn && row.retestOn > failure.date));
    return { medium, mode: failure && !retryScheduled ? 'awaiting_retest' : 'study' };
  }

  private async registrationClasses(id:string, db:Sql = this.connections.mysql) {
    const [[registration]] = await db.execute<(RowDataPacket & {classes:string})[]>(
      'SELECT vehicle_classes AS classes FROM learner_registrations WHERE id=?',[id]);
    return new Set(registration?.classes.split(/[+,;/]/).map(code=>code.trim().toUpperCase()).filter(Boolean));
  }

  private async studyCatalog(id:string, medium:Medium, db:Sql = this.connections.mysql) {
    const [classes,entries] = await Promise.all([this.registrationClasses(id,db),this.catalog.list(medium,db)]);
    const categories = new Set(entries.filter(entry=>entry.kind==='category').map(entry=>entry.id));
    const theory = entries.filter((entry):entry is Extract<LearningEntry,{kind:'theory'}> =>
      entry.kind==='theory' && (!entry.category || categories.has(entry.category)) &&
      (!entry.classes?.length || entry.classes.some(code=>classes.has(code.toUpperCase()))));
    return {entries,theory};
  }

  async overview(id: string) {
    const { medium } = await this.requireStudy(id);
    const {entries,theory} = await this.studyCatalog(id,medium);
    const usedCategories = new Set(theory.map(entry=>entry.category));
    const categories = entries.flatMap(entry=>entry.kind === 'category' && usedCategories.has(entry.id) ? [{ id:entry.id,title:entry.title }] : []);
    const lectures = theory.map(entry => ({
      id:entry.legacyNumber ?? entry.id,title:entry.title,
        category:entry.category ? `custom-${entry.category}` : entry.layout ?? 'theory',
        videoId:entry.videoId,youtubeUrl:entry.youtubeUrl,
        cards:entry.cards?.map((card,index) => index===0 && entry.mediaId ? { ...card,mediaId:entry.mediaId } : card) ?? [{ title:entry.title,explanation:entry.format==='text' ? entry.body : '',
          html:entry.format==='html' ? entry.body : null,mediaId:entry.mediaId,sign:null }]
    }));
    const papers = entries.flatMap((entry) => entry.kind==='exam'
      ? [{ id:entry.legacyNumber ?? entry.id,title:entry.title }] : []);
    const {reading,attempts} = await this.progress(id,false);
    const lectureIds = new Set(lectures.map(lecture=>lecture.id));
    return { medium, lectures,categories,papers,paperCount:papers.length,
      questionCount,durationMinutes:examMinutes,passMark,reading:reading.filter(item=>lectureIds.has(item.id)),attempts };
  }

  private async eligiblePractical(id:string, medium:Medium) {
    const classes = await this.registrationClasses(id);
    const [[next]]=await this.connections.mysql.execute<(RowDataPacket & {topic:string|null;classCode:string})[]>(`
      SELECT b.planned_topic AS topic,b.class_code AS classCode FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id
      WHERE b.registration_id=? AND b.completed_at IS NULL AND s.cancelled_at IS NULL
      AND (b.started_at IS NOT NULL OR s.starts_at>=UTC_TIMESTAMP()-INTERVAL 1 HOUR)
      ORDER BY b.started_at IS NULL,s.starts_at,b.id LIMIT 1`,[id]);
    const entries = await this.catalog.list(medium);
    if (medium !== 'en') {
      const defaults = await this.catalog.list('en');
      entries.push(...defaults.filter((entry) => entry.kind==='practical' && entry.dashboard));
    }
    return entries.filter((entry) => entry.kind==='practical' &&
      (!next?.topic || (entry.lessonTopic===next.topic && (entry.classes.length===0 || entry.classes.includes(next.classCode)))) &&
      ((entry.dashboard && !entry.classes.length) || entry.classes.some((code) => classes.has(code.toUpperCase()))));

  }

  async practical(id:string) {
    const { mode,medium } = await this.access(id);
    if (mode !== 'passed') throw new ForbiddenException('Practical materials are available after your written exam pass.');
    return (await this.eligiblePractical(id,medium)).filter((entry) => entry.kind==='practical' && !entry.dashboard);
  }

  async dashboardGuide(id:string) {
    const { mode,medium } = await this.access(id);
    if (mode!=='passed') throw new ForbiddenException('The school must confirm your DMT written pass first.');
    const guide = (await this.eligiblePractical(id,medium)).find((entry) => entry.kind==='practical' && entry.dashboard);
    return guide?.kind==='practical' && guide.dashboard ? { ...guide.dashboard,title:guide.title,mediaId:guide.mediaId,videoId:guide.videoId,youtubeUrl:guide.youtubeUrl } : null;
  }

  async attachment(id:string, mediaId:string) {
    const { mode,medium } = await this.access(id);
    let allowed = false;
    if (mode==='passed') {
      allowed = (await this.eligiblePractical(id,medium)).some((entry) => entryAttachments(entry).includes(mediaId));
    } else if (mode==='study') {
      const {theory} = await this.studyCatalog(id,medium);
      allowed = theory.some(entry=>entryAttachments(entry).includes(mediaId));
      if (!allowed) {
        const [[attempt]] = await this.connections.mysql.execute<RowDataPacket[]>(
          "SELECT id FROM student_mock_attempts WHERE registration_id=? AND JSON_SEARCH(authored_paper,'one',?,NULL,'$.questions[*].mediaId','$.questions[*].videoId') IS NOT NULL LIMIT 1",
          [id,mediaId]);
        allowed = Boolean(attempt);
      }
    }
    if (!allowed) throw new NotFoundException('Attachment not found.');
    return this.catalog.attachment(mediaId);
  }

  async progress(id: string, includeTitles = true, fullHistory = false) {
    const [expired] = await this.connections.mysql.execute<Attempt[]>(
      `SELECT ${attemptColumns} FROM student_mock_attempts WHERE registration_id = CAST(? AS UNSIGNED)
       AND submitted_at IS NULL AND expires_at <= UTC_TIMESTAMP()`, [id],
    );
    if (expired.length) await this.transaction(id, async (db) => {
      for (const item of expired) {
        const current = await this.find(db, id, item.id);
        if (!current.submittedAt) await this.finish(db, current);
      }
    });
    const [[reading], [attempts]] = await Promise.all([
      this.connections.mysql.execute<RowDataPacket[]>(
        `SELECT lecture_id AS id, active_seconds AS activeSeconds, ${timestamp('read_at')} AS readAt
         FROM student_lecture_progress WHERE registration_id = CAST(? AS UNSIGNED) ORDER BY lecture_id`, [id],
      ),
      this.connections.mysql.execute<RowDataPacket[]>(
        `SELECT id, paper_number AS paperNumber, medium, score, ${timestamp('started_at')} AS startedAt,
          ${timestamp('submitted_at')} AS submittedAt, ${timestamp('expires_at')} AS expiresAt
         FROM student_mock_attempts WHERE registration_id = CAST(? AS UNSIGNED) ORDER BY started_at DESC, id DESC ${fullHistory ? '' : 'LIMIT 50'}`, [id],
      ),
    ]);
    if (!includeTitles) return { reading,attempts };
    const { medium } = await this.access(id);
    const recorded = new Set(reading.map(item=>item.id));
    const entries = (await this.catalog.list()).filter((entry) =>
      entry.kind === 'theory' && recorded.has(entry.legacyNumber ?? entry.id) &&
      (entry.medium === medium || entry.legacyNumber === undefined));
    return { reading, attempts, lectureTitles:entries.map(({ id,title,legacyNumber }) => ({ id:legacyNumber ?? id,title })) };
  }

  async recordReading(id: string, lectureId: number, read: boolean) {
    return this.transaction(id, async (db) => {
      const { medium } = await this.requireStudy(id, db);
      const {theory} = await this.studyCatalog(id,medium,db);
      if (!theory.some(item=>(item.legacyNumber ?? item.id)===lectureId)) {
        throw new NotFoundException('Lesson not found.');
      }
      await db.execute(
        `INSERT INTO student_lecture_progress (registration_id, lecture_id, last_seen, read_at)
         VALUES (CAST(? AS UNSIGNED), ?, UTC_TIMESTAMP(), IF(?, UTC_TIMESTAMP(), NULL))
         ON DUPLICATE KEY UPDATE
           active_seconds = active_seconds + IF(TIMESTAMPDIFF(SECOND, last_seen, UTC_TIMESTAMP()) BETWEEN 5 AND 22,
             TIMESTAMPDIFF(SECOND, last_seen, UTC_TIMESTAMP()), 0),
           last_seen = IF(TIMESTAMPDIFF(SECOND, last_seen, UTC_TIMESTAMP()) >= 5, UTC_TIMESTAMP(), last_seen),
           read_at = COALESCE(read_at, IF(?, UTC_TIMESTAMP(), NULL))`, [id, lectureId, read, read],
      );
      const [rows] = await db.execute<RowDataPacket[]>(
        `SELECT lecture_id AS id, active_seconds AS activeSeconds, ${timestamp('read_at')} AS readAt
         FROM student_lecture_progress WHERE registration_id = CAST(? AS UNSIGNED) AND lecture_id = ?`, [id, lectureId],
      );
      return rows[0];
    });
  }

  async start(id: string, paperNumber: number) {
    return this.transaction(id, async (db) => {
      const { medium } = await this.requireStudy(id, db);
      const [rows] = await db.execute<Attempt[]>(
        `SELECT ${attemptColumns} FROM student_mock_attempts WHERE registration_id = CAST(? AS UNSIGNED)
         AND submitted_at IS NULL ORDER BY started_at DESC LIMIT 1`, [id],
      );
      const active = rows[0] ? this.normalizeAttempt(rows[0]) : undefined;
      if (active && !active.expired) return this.view(active);
      if (active) await this.finish(db, active);
      const entry = (await this.catalog.list(medium,db)).find((item) =>
        item.kind==='exam' && (item.legacyNumber ?? item.id)===paperNumber);
      if (entry?.kind !== 'exam') throw new NotFoundException('Mock exam not found.');
      const authoredPaper: AuthoredPaper = { title:entry.title,questions:entry.questions };
      const attemptId = randomUUID();
      await db.execute(
        `INSERT INTO student_mock_attempts (id, registration_id, paper_number, medium, started_at, expires_at, answers, authored_paper)
         VALUES (?, CAST(? AS UNSIGNED), ?, ?, UTC_TIMESTAMP(), TIMESTAMPADD(MINUTE, ?, UTC_TIMESTAMP()), JSON_OBJECT(), ?)`,
        [attemptId, id, paperNumber, medium, examMinutes, JSON.stringify(authoredPaper)],
      );
      return this.view(await this.find(db, id, attemptId));
    });
  }

  async attempt(id: string, attemptId: string, action?: { question: number; choice: number } | 'submit') {
    return this.transaction(id, async (db) => {
      await this.requireStudy(id, db);
      const attempt = await this.find(db, id, attemptId);
      if (!attempt.submittedAt) {
        if (attempt.expired || action === 'submit') {
          await this.finish(db, attempt);
        } else if (action) {
          const answers = { ...attempt.answers, [action.question]: action.choice };
          await db.execute('UPDATE student_mock_attempts SET answers = ? WHERE id = ?', [JSON.stringify(answers), attemptId]);
        }
      }
      return this.view(await this.find(db, id, attemptId));
    });
  }

  async lessonRequests(id: string) {
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(
      `SELECT DATE_FORMAT(requested_day, '%Y-%m-%d') AS date FROM student_lesson_requests
       WHERE registration_id = CAST(? AS UNSIGNED) ORDER BY requested_day DESC LIMIT 50`, [id],
    );
    return rows;
  }

  async requestLesson(id: string, date: string) {
    return this.transaction(id, async (db) => {
      if ((await this.access(id, db)).mode !== 'passed') throw new ForbiddenException('The school must confirm a DMT written pass first.');
      if (date < localDate()) throw new BadRequestException('Select today or a future date.');
      await db.execute(
        `INSERT INTO student_lesson_requests (registration_id, requested_day, requested_by_student_at)
         VALUES (CAST(? AS UNSIGNED), ?, UTC_TIMESTAMP())
         ON DUPLICATE KEY UPDATE requested_day = student_lesson_requests.requested_day`, [id, date],
      );
      return { date };
    });
  }

  private async requireStudy(id: string, db?: Sql) {
    const access = await this.access(id, db);
    if (access.mode !== 'study') throw new ForbiddenException('Theory practice is unavailable for this registration.');
    return access;
  }

  private async find(db: Sql, id: string, attemptId: string) {
    const [rows] = await db.execute<Attempt[]>(
      `SELECT ${attemptColumns} FROM student_mock_attempts WHERE registration_id = CAST(? AS UNSIGNED) AND id = ?`, [id, attemptId],
    );
    if (!rows[0]) throw new NotFoundException('Attempt not found');
    return this.normalizeAttempt(rows[0]);
  }

  private normalizeAttempt(row: Attempt): Attempt {
    return { ...row, authoredPaper: typeof row.authoredPaper === 'string' ? JSON.parse(row.authoredPaper) : row.authoredPaper,
      answers: typeof row.answers === 'string' ? JSON.parse(row.answers) : row.answers };
  }

  private async finish(db: Sql, attempt: Attempt) {
    const questions = this.attemptPaper(attempt).questions;
    const score = questions.filter(({ correct }, index) => attempt.answers[index] === correct).length;
    await db.execute(
      'UPDATE student_mock_attempts SET score = ?, submitted_at = LEAST(UTC_TIMESTAMP(), expires_at) WHERE id = ?', [score, attempt.id],
    );
  }

  private view(attempt: Attempt) {
    const { title,questions } = this.attemptPaper(attempt);
    return {
      id: attempt.id, title, paperNumber: attempt.paperNumber, medium: attempt.medium, expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt, score: attempt.score, answers: attempt.answers, serverNow: new Date().toISOString(),
      questions: questions.map(({ question, options, sign, mediaId, videoId, youtubeUrl, correct, explanation }, index) => ({
        question, options, sign, mediaId, videoId, youtubeUrl,
        ...(attempt.submittedAt && attempt.answers[index] !== correct ? { correct, explanation } : {}),
      })),
    };
  }

  private attemptPaper(attempt:Attempt) {
    if (!attempt.authoredPaper) throw new NotFoundException('The saved mock exam is unavailable.');
    return attempt.authoredPaper;
  }

  private async transaction<T>(id: string, work: (db: PoolConnection) => Promise<T>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await db.execute('SELECT id FROM learner_registrations WHERE id = CAST(? AS UNSIGNED) FOR UPDATE', [id]);
      const result = await work(db);
      await db.commit();
      return result;
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }
}

@Module({ imports:[StaffModule], controllers:[LearningCatalogController,LearningTranslationController], providers: [LearningService,LearningCatalog,LearningUploadGuard,LearningTranslation], exports: [LearningService] })
export class LearningModule {}
