-- Keep migration retry safe if the column was added before session revocation completed.
SET @staff_otp_column_sql = IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='staff_accounts' AND COLUMN_NAME='must_change_password'),
  'SELECT 1',
  'ALTER TABLE staff_accounts ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE'
);
PREPARE staff_otp_column_statement FROM @staff_otp_column_sql;
EXECUTE staff_otp_column_statement;
DEALLOCATE PREPARE staff_otp_column_statement;

-- Existing staff sessions must pass the new verification; learner and kiosk sessions remain valid.
DELETE FROM staff_sessions;
