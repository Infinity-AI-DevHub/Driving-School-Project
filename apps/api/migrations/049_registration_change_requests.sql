CREATE TABLE IF NOT EXISTS learner_registration_changes (
  id CHAR(36) PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  branch_id CHAR(36) NOT NULL,
  requested_by CHAR(36) NOT NULL,
  requested_at DATETIME NOT NULL,
  previous_values JSON NOT NULL,
  proposed_values JSON NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  reviewed_by CHAR(36),
  reviewed_at DATETIME,
  INDEX branch_changes (branch_id,status,requested_at),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (requested_by) REFERENCES staff_accounts(id),
  FOREIGN KEY (reviewed_by) REFERENCES staff_accounts(id)
);
