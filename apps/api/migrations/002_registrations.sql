CREATE TABLE IF NOT EXISTS learner_registrations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id CHAR(36) NOT NULL,
  request_id CHAR(36) NOT NULL UNIQUE,
  request_hash CHAR(64) NOT NULL,
  registered_on DATE NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  vehicle_classes VARCHAR(120) NOT NULL,
  application JSON NOT NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL,
  card_issued_by CHAR(36),
  card_issued_at DATETIME,
  INDEX branch_registrations (branch_id, id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (created_by) REFERENCES staff_accounts(id),
  FOREIGN KEY (card_issued_by) REFERENCES staff_accounts(id)
);
