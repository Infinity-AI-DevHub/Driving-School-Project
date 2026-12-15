CREATE TABLE IF NOT EXISTS learner_registration_drafts (
  branch_id CHAR(36) NOT NULL,
  staff_id CHAR(36) NOT NULL,
  request_id CHAR(36) NOT NULL,
  draft JSON NOT NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (branch_id, staff_id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (staff_id) REFERENCES staff_accounts(id) ON DELETE CASCADE
);
