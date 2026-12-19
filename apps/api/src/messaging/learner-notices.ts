import { randomUUID } from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { config } from '../infrastructure/config';

export const noticesEnabled = () => config.SMS_PROVIDER === 'textlk' && config.SMS_AUTOMATION_ENABLED === 'true';
export const school = 'Ruwansiri Driving School: ';
const timeLabel = new Intl.DateTimeFormat('en-LK', { timeZone:'Asia/Colombo', dateStyle:'medium', timeStyle:'short' });

const money = new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function registrationWelcome(reference: string) {
  return `Thank you for choosing Ruwansiri Driving School! A warm welcome to our driving school family. Your registration ${reference} is confirmed. Stay tuned for updates on your driving journey. We look forward to helping you become a confident driver!`;
}

export function paymentConfirmation(receipt: string, amount: number, paid: number, balance: number) {
  const lkr = (cents: number) => `LKR ${money.format(cents / 100)}`;
  return `Thank you for your payment of ${lkr(amount)}. Receipt RC-${receipt.padStart(6,'0')}. Total paid: ${lkr(paid)}. Remaining balance: ${lkr(balance)}. Thank you for choosing Ruwansiri Driving School!`;
}

export async function learnerNotice(db: PoolConnection, registration: string, category: string, key: string, message: string) {
  if (!noticesEnabled()) return;
  await db.execute(
    `INSERT INTO sms_outbox (event_key,category,registration_id,message,due_at,expires_at)
     VALUES (?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 24 HOUR)
     ON DUPLICATE KEY UPDATE event_key=sms_outbox.event_key`, [key,category,registration,school+message]);
}

export async function bookingNotices(db: PoolConnection, bookingIds: string[], action: 'booked'|'rescheduled'|'cancelled') {
  if (!noticesEnabled() || !bookingIds.length) return;
  await db.query(`UPDATE sms_outbox SET status='skipped',message='',updated_at=UTC_TIMESTAMP()
    WHERE booking_id IN (?) AND status='pending'`, [bookingIds]);
  const [rows] = await db.query<(RowDataPacket & { id: string; registration: string; at: string })[]>(
    `SELECT b.id,CAST(b.registration_id AS CHAR) AS registration,DATE_FORMAT(s.starts_at,'%Y-%m-%dT%H:%i:%sZ') AS at
     FROM training_bookings b JOIN training_slots s ON s.id=b.slot_id WHERE b.id IN (?)`, [bookingIds]);
  for (const row of rows) {
    const local = timeLabel.format(new Date(row.at));
    const message = action === 'cancelled' ? `Your driving lesson on ${local} was cancelled. Please rebook in the student portal.` :
      `Your driving lesson is ${action==='booked'?'confirmed':'rescheduled'} for ${local}. Check your student portal for details.`;
    const stamp = row.at.slice(0,19).replace('T',' ');
    const occurrence = randomUUID();
    const cancelled = action === 'cancelled';
    await db.execute(
      `INSERT INTO sms_outbox (event_key,category,registration_id,message,due_at,expires_at,booking_id,expected_start,expected_cancelled)
       VALUES (?,?,?,?,UTC_TIMESTAMP(),IF(?,UTC_TIMESTAMP()+INTERVAL 24 HOUR,?),?,?,?)`,
      [`lesson:${occurrence}`,`lesson_${action}`,row.registration,school+message,cancelled,stamp,row.id,stamp,cancelled]);
  }
}
