import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, Module, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { examMinutes, lectures, media, paper, paperCount, passMark, questionCount, type Medium } from './content';

type Mode = 'study' | 'awaiting_retest' | 'passed';
type Attempt = RowDataPacket & {
  id: string; paperNumber: number; medium: Medium; expiresAt: string;
  answers: Record<string, number>; submittedAt: string | null; score: number | null; expired: number;
};
type Exam = { date: string; result: string };
type Access = { medium: Medium; mode: Mode };
type Sql = Pick<PoolConnection, 'execute'>;

export const numberSchema = z.number().int().min(1).max(paperCount);
export const lectureSchema = z.object({ id: z.number().int().min(1).max(lectures('en').length), read: z.boolean().default(false) }).strict();
export const answerSchema = z.object({
  question: z.number().int().min(0).max(questionCount - 1), choice: z.number().int().min(0).max(3),
}).strict();
export const bookingSchema = z.object({ date: z.iso.date() }).strict();

const timestamp = (field: string) => `DATE_FORMAT(${field}, '%Y-%m-%dT%H:%i:%sZ')`;
const attemptColumns = `id, paper_number AS paperNumber, medium, ${timestamp('expires_at')} AS expiresAt,
  answers, ${timestamp('submitted_at')} AS submittedAt, score, expires_at <= UTC_TIMESTAMP() AS expired`;
const localDate = () => new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Colombo' }).format(new Date());

@Injectable()
export class LearningService {
  constructor(private readonly connections: Connections) {}

  async access(id: string, db: Sql = this.connections.mysql): Promise<Access> {
    type Row = RowDataPacket & { medium: string | null; passed: number; written: Exam[] | null };
    const [rows] = await db.execute<Row[]>(
      `SELECT JSON_UNQUOTE(JSON_EXTRACT(r.application, '$.theoryMedium')) AS medium,
        EXISTS(SELECT 1 FROM learner_dmt_revisions p WHERE p.registration_id = r.id
          AND JSON_SEARCH(p.details, 'one', 'Passed', NULL, '$.written[*].result') IS NOT NULL) AS passed,
        (SELECT JSON_EXTRACT(d.details, '$.written') FROM learner_dmt_revisions d
         WHERE d.registration_id = r.id ORDER BY d.revision DESC LIMIT 1) AS written
       FROM learner_registrations r WHERE r.id = CAST(? AS UNSIGNED)`, [id],
    );
    const row = rows[0];
    if (!row) throw new NotFoundException('Registration not found');
    const medium = media.find((value) => value === row.medium) ?? 'en';
    if (row.passed) return { medium, mode: 'passed' };
    const entries = row.written ?? [];
    const failure = entries.filter(({ result }) => result === 'Failed' || result === 'Absent').at(-1);
    const retryScheduled = failure && entries.some(({ result, date }) => result === 'Scheduled' && date > failure.date);
    return { medium, mode: failure && !retryScheduled ? 'awaiting_retest' : 'study' };
  }

  async overview(id: string) {
    const { medium } = await this.requireStudy(id);
    return { medium, lectures: lectures(medium), paperCount, questionCount, durationMinutes: examMinutes, passMark, ...await this.progress(id) };
  }

  async progress(id: string) {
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
         FROM student_mock_attempts WHERE registration_id = CAST(? AS UNSIGNED) ORDER BY started_at DESC, id DESC LIMIT 50`, [id],
      ),
    ]);
    return { reading, attempts, lectureTitles: lectures('en').map(({ id, title }) => ({ id, title })) };
  }

  async recordReading(id: string, lectureId: number, read: boolean) {
    return this.transaction(id, async (db) => {
      await this.requireStudy(id, db);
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
      const active = rows[0];
      if (active && !active.expired) return this.view(active);
      if (active) await this.finish(db, active);
      const attemptId = randomUUID();
      await db.execute(
        `INSERT INTO student_mock_attempts (id, registration_id, paper_number, medium, started_at, expires_at, answers)
         VALUES (?, CAST(? AS UNSIGNED), ?, ?, UTC_TIMESTAMP(), TIMESTAMPADD(MINUTE, ?, UTC_TIMESTAMP()), JSON_OBJECT())`,
        [attemptId, id, paperNumber, medium, examMinutes],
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
    return rows[0];
  }

  private async finish(db: Sql, attempt: Attempt) {
    const questions = paper(attempt.paperNumber, attempt.medium);
    const score = questions.filter(({ correct }, index) => attempt.answers[index] === correct).length;
    await db.execute(
      'UPDATE student_mock_attempts SET score = ?, submitted_at = LEAST(UTC_TIMESTAMP(), expires_at) WHERE id = ?', [score, attempt.id],
    );
  }

  private view(attempt: Attempt) {
    const questions = paper(attempt.paperNumber, attempt.medium);
    return {
      id: attempt.id, paperNumber: attempt.paperNumber, medium: attempt.medium, expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt, score: attempt.score, answers: attempt.answers, serverNow: new Date().toISOString(),
      questions: questions.map(({ question, options, sign, correct, explanation }, index) => ({
        question, options, sign,
        ...(attempt.submittedAt && attempt.answers[index] !== correct ? { correct, explanation } : {}),
      })),
    };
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

@Module({ providers: [LearningService], exports: [LearningService] })
export class LearningModule {}
