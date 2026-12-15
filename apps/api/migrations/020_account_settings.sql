ALTER TABLE staff_accounts
  ADD COLUMN mobile CHAR(11) NULL UNIQUE,
  ADD COLUMN text_size ENUM('compact','standard','large') NULL,
  ADD COLUMN reduce_motion BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE student_accounts
  ADD COLUMN display_name VARCHAR(120) NULL,
  ADD COLUMN text_size ENUM('compact','standard','large') NULL,
  ADD COLUMN reduce_motion BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS account_contact_changes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  audience ENUM('staff','student') NOT NULL,
  account_id VARCHAR(36) NOT NULL,
  field ENUM('email','mobile') NOT NULL,
  previous_value VARCHAR(254),
  proposed_value VARCHAR(254) NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  pending_slot TINYINT GENERATED ALWAYS AS (IF(status='pending',1,NULL)) STORED,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at DATETIME,
  reviewed_by CHAR(36),
  UNIQUE (audience,account_id,field,pending_slot),
  INDEX (status,id),
  FOREIGN KEY (reviewed_by) REFERENCES staff_accounts(id)
);
