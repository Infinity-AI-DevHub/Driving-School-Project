import { randomBytes } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import type { Connections } from '../infrastructure/connections';

const accounts = {
  student: { table: 'student_accounts', key: 'registration_id' },
  employee: { table: 'staff_accounts', key: 'id' },
} as const;

export const studentQr = z.string().regex(/^ruwansiri:student:[a-f0-9]{48}$/);
export const employeeQr = z.string().regex(/^ruwansiri:employee:[a-f0-9]{48}$/);

export async function accountDigitalId(db: Connections['mysql'], type: keyof typeof accounts, id: string) {
  const { table, key } = accounts[type];
  const select = `SELECT digital_id AS code FROM ${table} WHERE ${key}=?`;
  let [[row]] = await db.execute<(RowDataPacket & { code: string | null })[]>(select, [id]);
  if (!row?.code) {
    await db.execute(`UPDATE ${table} SET digital_id=? WHERE ${key}=? AND digital_id IS NULL`,
      [randomBytes(24).toString('hex'), id]);
    [[row]] = await db.execute<(RowDataPacket & { code: string | null })[]>(select, [id]);
  }
  return row?.code ? `ruwansiri:${type}:${row.code}` : null;
}
