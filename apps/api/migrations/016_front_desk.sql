CREATE TABLE IF NOT EXISTS learner_enquiries (
  id CHAR(36) PRIMARY KEY,
  branch_id CHAR(36) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  mobile VARCHAR(28) NOT NULL,
  channel ENUM('Walk-in','Phone','Web','Other') NOT NULL,
  notes VARCHAR(500) NOT NULL,
  registration_id BIGINT UNSIGNED UNIQUE,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (branch_id,created_at),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (created_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS learner_document_checklist (
  registration_id BIGINT UNSIGNED NOT NULL,
  document_type ENUM('photos','birth_certificate','nic_copy','licence_copy','medical_certificate') NOT NULL,
  received_by CHAR(36) NOT NULL,
  received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (registration_id,document_type),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (received_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS learner_signed_applications (
  registration_id BIGINT UNSIGNED NOT NULL,
  page SMALLINT UNSIGNED NOT NULL,
  jpeg BLOB NOT NULL,
  recorded_by CHAR(36) NOT NULL,
  recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (registration_id,page),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (recorded_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS learner_payments (
  receipt_number BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id CHAR(36) NOT NULL UNIQUE,
  registration_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('Deposit','Instalment') NOT NULL,
  method ENUM('Cash','Card','Bank transfer') NOT NULL,
  amount_cents INT UNSIGNED NOT NULL,
  reference VARCHAR(100) NOT NULL,
  recorded_by CHAR(36) NOT NULL,
  recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (registration_id,receipt_number),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (recorded_by) REFERENCES staff_accounts(id),
  CHECK (amount_cents>0)
);

CREATE TABLE IF NOT EXISTS vehicle_handover_fleet_links (
  expense_id CHAR(36) PRIMARY KEY,
  fuel_id CHAR(36) UNIQUE,
  maintenance_id CHAR(36) UNIQUE,
  linked_by CHAR(36) NOT NULL,
  linked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (expense_id) REFERENCES vehicle_handover_expenses(id),
  FOREIGN KEY (fuel_id) REFERENCES fleet_fuel(id),
  FOREIGN KEY (maintenance_id) REFERENCES fleet_maintenance(id),
  FOREIGN KEY (linked_by) REFERENCES staff_accounts(id),
  CHECK ((fuel_id IS NULL) <> (maintenance_id IS NULL))
);
