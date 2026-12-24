-- Preserve complete bilingual automatic and owner-composed messages.
ALTER TABLE sms_outbox MODIFY COLUMN message VARCHAR(1200) NOT NULL;
