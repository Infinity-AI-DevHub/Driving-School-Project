import { randomUUID } from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { config } from '../infrastructure/config';
import { bookingMessage, learnerMessage, type LocalizedSms } from './sms-templates';
export { registrationWelcome, paymentConfirmation } from './sms-templates';

export const noticesEnabled = () => config.SMS_PROVIDER === 'textlk' && config.SMS_AUTOMATION_ENABLED === 'true';
export const school = 'Ruwansiri Driving School: ';
export async function learnerNotice(db: PoolConnection, registration: string, category: string, key: string, message: LocalizedSms) {
  if (!noticesEnabled()) return;
  const [[learner]] = await db.execute<RowDataPacket[]>(
    "SELECT JSON_UNQUOTE(JSON_EXTRACT(application,'$.theoryMedium')) AS medium FROM learner_registrations WHERE id=?", [registration]);
  if (!learner) return;
  await db.execute(
    `INSERT INTO sms_outbox (event_key,category,registration_id,message,due_at,expires_at)
     VALUES (?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 24 HOUR)
     ON DUPLICATE KEY UPDATE event_key=sms_outbox.event_key`, [key,category,registration,learnerMessage(learner.medium,message)]);
}

export async function bookingNotices(db: PoolConnection, bookingIds: string[], action: 'booked'|'rescheduled'|'cancelled') {
  if (!noticesEnabled() || !bookingIds.length) return;
  await db.query(`UPDATE sms_outbox SET status='skipped',message='',updated_at=UTC_TIMESTAMP()
    WHERE booking_id IN (?) AND status='pending'`, [bookingIds]);
  const [rows] = await db.query<(RowDataPacket & { id: string; registration: string; at: string; medium: string | null })[]>(
    `SELECT b.id,CAST(b.registration_id AS CHAR) AS registration,DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS at,
     JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.theoryMedium')) AS medium
     FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id JOIN learner_registrations r ON r.id=b.registration_id WHERE b.id IN (?)`, [bookingIds]);
  for (const row of rows) {
    const stamp = row.at.slice(0,19).replace('T',' ');
    const occurrence = randomUUID();
    const cancelled = action === 'cancelled';
    await db.execute(
      `INSERT INTO sms_outbox (event_key,category,registration_id,message,due_at,expires_at,booking_id,expected_start,expected_cancelled)
       VALUES (?,?,?,?,UTC_TIMESTAMP(),IF(?,UTC_TIMESTAMP()+INTERVAL 24 HOUR,?),?,?,?)`,
      [`lesson:${occurrence}`,`lesson_${action}`,row.registration,learnerMessage(row.medium,bookingMessage(row.at,action)),cancelled,stamp,row.id,stamp,cancelled]);
  }
}
