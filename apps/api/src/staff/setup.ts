import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { createConnection } from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2/promise';
import { config } from '../infrastructure/config';
import { Connections } from '../infrastructure/connections';
import { hashPassword } from '../auth/credentials';
import { sriLankanMobile } from '../messaging/textlk';
import { registrationIdSchema } from '../registration/contracts';
import { emailSchema,passwordSchema, staffMobileSchema, staffSchema } from './contracts';
import { StaffRepository } from './repository';

async function migrate() {
  const db = await createConnection({ uri: config.DATABASE_URL, multipleStatements: true });
  try {
    const [lock] = await db.query<(RowDataPacket & { acquired: number })[]>("SELECT GET_LOCK('ruwansiri-migrations', 10) AS acquired");
    if (lock[0]?.acquired !== 1) throw new Error('Could not acquire migration lock');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(255) PRIMARY KEY)');
    const [applied] = await db.query<(RowDataPacket & { name: string })[]>('SELECT name FROM schema_migrations');
    const appliedNames = new Set(applied.map(({ name }) => name));

    const directory = resolve(__dirname, '../../migrations');
    const files = (await readdir(directory)).filter((name) => /^\d+_.*\.sql$/.test(name)).sort();
    for (const file of files) {
      if (appliedNames.has(file)) continue;
      try {
        let sql = await readFile(resolve(directory, file), 'utf8');
        if (file === '035_finance.sql') {
          const [[database]] = await db.query<(RowDataPacket & { collation: string })[]>(
            'SELECT @@collation_database AS collation',
          );
          if (!/^utf8mb4_[a-z0-9_]+$/.test(database.collation)) {
            throw new Error('The finance migration requires a database with an utf8mb4 collation.');
          }
          // JSON_TABLE and the existing payment columns must use the same database collation.
          sql = sql.replaceAll('utf8mb4_0900_ai_ci', database.collation);
        }
        await db.query(sql);
        await db.execute('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
      } catch (error: unknown) {
        if (error instanceof Error && 'code' in error && typeof error.code === 'string') {
          const detail = 'sqlMessage' in error && typeof error.sqlMessage === 'string'
            ? error.sqlMessage.replace(/[\r\n\t]/g, ' ').slice(0, 500)
            : 'Check the database connection and permissions.';
          throw new Error(`Migration ${file} failed (${error.code}): ${detail}`);
        }
        throw error;
      }
      process.stdout.write(`Applied ${file}\n`);
    }
  } finally {
    await db.end();
  }
}

async function initializeOwner() {
  if (process.stdin.isTTY) throw new Error('Provide the owner password through standard input');
  const password = (await buffer(process.stdin)).toString('utf8').replace(/\r?\n$/, '');
  const parsed = staffSchema.safeParse({
    email: process.argv[3],
    displayName: process.argv[4],
    password:passwordSchema.parse(password),
    mobile:process.argv[5],
    role: 'owner',
    branchIds: [],
  });
  if (!parsed.success) throw new Error('Provide an email, display name, Sri Lankan mobile number and password of 15 to 128 characters');

  const connections = new Connections();
  try {
    const { password, ...account } = parsed.data;
    await new StaffRepository(connections).initializeOwner(account, await hashPassword(password));
    process.stdout.write('Initial owner created\n');
  } finally {
    await connections.onApplicationShutdown();
  }
}

async function initializeTestStudent() {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(config.WEB_ORIGIN).hostname)) {
    throw new Error('Test student setup requires a local web origin');
  }
  if (process.stdin.isTTY) throw new Error('Provide the test student password through standard input');
  const id = registrationIdSchema.parse(process.argv[3]);
  const password = passwordSchema.parse((await buffer(process.stdin)).toString('utf8').replace(/\r?\n$/, ''));
  const connections = new Connections();
  try {
    const [rows] = await connections.mysql.execute<(RowDataPacket & { email: string; mobile: string })[]>(
      `SELECT JSON_UNQUOTE(JSON_EXTRACT(application, '$.email')) AS email,
              JSON_UNQUOTE(JSON_EXTRACT(application, '$.personalPhone')) AS mobile
       FROM learner_registrations WHERE id = CAST(? AS UNSIGNED)`, [id],
    );
    const registration = rows[0];
    if (!registration?.email.endsWith('.example')) throw new Error('Use a fictional registration with a .example email address');
    const mobile = sriLankanMobile(registration.mobile);
    if (!mobile) throw new Error('The registration requires a Sri Lankan mobile number');
    await connections.mysql.execute(
      'INSERT INTO student_accounts (registration_id, mobile, password_hash, created_at) VALUES (CAST(? AS UNSIGNED), ?, ?, UTC_TIMESTAMP())',
      [id, mobile, await hashPassword(password)],
    );
    process.stdout.write('Local test student created\n');
  } finally {
    await connections.onApplicationShutdown();
  }
}

async function initializeAttendanceKiosk() {
  if (process.stdin.isTTY) throw new Error('Provide the kiosk password through standard input');
  const branch = z.uuid().parse(process.argv[3]);
  const username = z.string().trim().toLowerCase().regex(/^attendance(?:-[a-z0-9_-]{1,53})?$/).parse(process.argv[4] ?? 'attendance');
  const password = (await buffer(process.stdin)).toString('utf8').replace(/\r?\n$/, '');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(config.WEB_ORIGIN).hostname);
  if (password.length < (local ? 10 : 15) || password.length > 128) throw new Error('Choose a longer kiosk password');
  const connections = new Connections();
  try {
    await connections.mysql.execute('INSERT INTO attendance_kiosks (id,username,branch_id,password_hash) VALUES (?,?,?,?)',
      [randomUUID(),username,branch,await hashPassword(password)]);
    process.stdout.write('Attendance account created\n');
  } finally {
    await connections.onApplicationShutdown();
  }
}

async function bootstrapOwnerMobile() {
  const email=emailSchema.parse(process.argv[3]);
  const mobile=staffMobileSchema.parse(process.argv[4]);
  const connections=new Connections();
  try {
    await new StaffRepository(connections).bootstrapMobile(email,mobile);
    process.stdout.write('Owner mobile number registered\n');
  } finally { await connections.onApplicationShutdown(); }
}

async function main() {
  switch (process.argv[2]) {
    case 'migrate': return migrate();
    case 'owner': return initializeOwner();
    case 'owner-mobile': return bootstrapOwnerMobile();
    case 'test-student': return initializeTestStudent();
    case 'attendance': return initializeAttendanceKiosk();
    default: throw new Error('Use the migrate, owner, owner-mobile, test-student or attendance command');
  }
}

void main().catch((error: unknown) => {
  const safeMessage = error instanceof Error && !('code' in error) ? error.message : 'Database or setup operation failed';
  process.stderr.write(`${safeMessage}\n`);
  process.exitCode = 1;
});
