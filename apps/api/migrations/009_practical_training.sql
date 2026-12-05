CREATE TABLE IF NOT EXISTS training_assignments (
  registration_id BIGINT UNSIGNED NOT NULL,
  class_code VARCHAR(32) NOT NULL,
  instructor_id CHAR(36) NOT NULL,
  vehicle_id CHAR(36) NOT NULL,
  assigned_by CHAR(36) NOT NULL,
  assigned_at DATETIME NOT NULL,
  PRIMARY KEY (registration_id, class_code),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (instructor_id) REFERENCES staff_accounts(id),
  FOREIGN KEY (vehicle_id) REFERENCES fleet_vehicles(id),
  FOREIGN KEY (assigned_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS training_extra_credits (
  id CHAR(36) PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  class_code VARCHAR(32) NOT NULL,
  lessons SMALLINT UNSIGNED NOT NULL,
  amount_lkr DECIMAL(12,2) NOT NULL,
  receipt_reference VARCHAR(100) NOT NULL,
  recorded_by CHAR(36) NOT NULL,
  recorded_at DATETIME NOT NULL,
  UNIQUE (registration_id, receipt_reference, class_code),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (recorded_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS training_slots (
  id CHAR(36) PRIMARY KEY,
  branch_id CHAR(36) NOT NULL,
  instructor_id CHAR(36) NOT NULL,
  starts_at DATETIME NOT NULL,
  UNIQUE (instructor_id, starts_at),
  INDEX (branch_id, starts_at),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (instructor_id) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS training_bookings (
  id CHAR(36) PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  class_code VARCHAR(32) NOT NULL,
  slot_id CHAR(36) NOT NULL UNIQUE,
  vehicle_id CHAR(36) NOT NULL,
  booked_at DATETIME NOT NULL,
  started_at DATETIME,
  completed_at DATETIME,
  topics JSON,
  score TINYINT UNSIGNED,
  comments VARCHAR(500),
  qr_hash CHAR(64),
  qr_expires_at DATETIME,
  INDEX (registration_id, class_code),
  INDEX (vehicle_id, slot_id),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (slot_id) REFERENCES training_slots(id),
  FOREIGN KEY (vehicle_id) REFERENCES fleet_vehicles(id),
  CHECK (score IS NULL OR score <= 100)
);
