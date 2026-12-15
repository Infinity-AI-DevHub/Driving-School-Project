import type { PoolConnection } from 'mysql2/promise';

export type Audience = 'staff' | 'student';
export type ContactField = 'email' | 'mobile';

export async function recordOwnerContactEdit(db: PoolConnection, audience: Audience, id: string, field: ContactField,
  previous: string | null, proposed: string, owner: string) {
  if (previous === proposed) return;
  await db.execute(
    `UPDATE account_contact_changes SET status='rejected',reviewed_at=UTC_TIMESTAMP(),reviewed_by=?
     WHERE audience=? AND account_id=? AND field=? AND status='pending'`, [owner, audience, id, field]);
  await db.execute(
    `INSERT INTO account_contact_changes (audience,account_id,field,previous_value,proposed_value,status,requested_at,reviewed_at,reviewed_by)
     VALUES (?,?,?,?,?,'approved',UTC_TIMESTAMP(),UTC_TIMESTAMP(),?)`, [audience, id, field, previous, proposed, owner]);
}
