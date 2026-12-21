import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import sharp from 'sharp';
import { z } from 'zod';
import type { Connections } from '../infrastructure/connections';

const accounts = {
  staff: { table: 'staff_accounts', key: 'id' },
  student: { table: 'student_accounts', key: 'registration_id' },
} as const;

type Audience = keyof typeof accounts;
type Database = Connections['mysql'];

export const captureSchema = z.object({
  jpeg: z.string().min(4).max(80_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).strict();

export function requireProfilePhoto(captured: boolean | number | undefined) {
  if (!captured) throw new ForbiddenException({
    message: 'Capture your digital ID photo before using the portal.',
    code: 'PROFILE_PHOTO_REQUIRED',
  });
}

export async function requestProfileRecapture(db: Database, kind: Audience, id: string, actor: string) {
  const connection = await db.getConnection();
  const { table, key } = accounts[kind];
  try {
    await connection.beginTransaction();
    const [staff] = await connection.execute<(RowDataPacket & {id:string;role:string})[]>(
      'SELECT id,role FROM staff_accounts WHERE id IN (?,?) ORDER BY id FOR UPDATE', [actor, kind === 'staff' ? id : actor]);
    const role = staff.find(account => account.id === actor)?.role;
    if (role !== 'owner' && !(role === 'main_office' && kind === 'student')) throw new ForbiddenException('Account identity management access is required.');
    const [[target]] = await connection.execute<RowDataPacket[]>(`SELECT ${key} FROM ${table} WHERE ${key}=? FOR UPDATE`, [id]);
    if (!target) throw new NotFoundException('Account not found.');
    await connection.execute(`UPDATE ${table} SET portrait_jpeg=NULL WHERE ${key}=?`, [id]);
    await connection.execute('INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,?,?,UTC_TIMESTAMP())',
      [actor, `digital_id.${kind}.recapture_requested`, id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function profilePhotoStatus(db: Database, kind: Audience, id: string) {
  const { table, key } = accounts[kind];
  const [[row]] = await db.execute<(RowDataPacket & { captured: number })[]>(
    `SELECT portrait_jpeg IS NOT NULL AS captured FROM ${table} WHERE ${key}=?`, [id],
  );
  if (!row) throw new NotFoundException('Account not found.');
  return { captured: Boolean(row.captured) };
}

export async function profilePortrait(db: Database, kind: Audience, id: string) {
  const { table, key } = accounts[kind];
  const [[row]] = await db.execute<(RowDataPacket & { photo: Buffer | null })[]>(
    `SELECT portrait_jpeg AS photo FROM ${table} WHERE ${key}=?`, [id],
  );
  return row?.photo?.toString('base64');
}

export async function saveProfileCapture(db: Database, kind: Audience, id: string, input: string) {
  if ((await profilePhotoStatus(db, kind, id)).captured) return;
  let jpeg: Buffer;
  try {
    const binary = Buffer.from(input, 'base64');
    if (binary.toString('base64') !== input) throw new Error('Invalid capture');
    const image = sharp(binary, { limitInputPixels: 512 * 512, failOn: 'warning' });
    const { format, width, height } = await image.metadata();
    if (format !== 'jpeg' || width !== 320 || height !== 320) throw new Error('Invalid capture');
    jpeg = await image.jpeg({ quality: 76 }).toBuffer();
    if (jpeg.length > 60_000) throw new Error('Invalid capture size');
  } catch {
    throw new BadRequestException('Capture a clear profile photo with your front camera and try again.');
  }

  const { table, key } = accounts[kind];
  const [result] = await db.execute<ResultSetHeader>(
    `UPDATE ${table} SET portrait_jpeg=? WHERE ${key}=? AND portrait_jpeg IS NULL`, [jpeg, id],
  );
  if (!result.affectedRows && !(await profilePhotoStatus(db, kind, id)).captured) {
    throw new NotFoundException('Account not found.');
  }
}
