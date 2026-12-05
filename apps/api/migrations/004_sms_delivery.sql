CREATE TABLE IF NOT EXISTS learner_sms_dispatches (
  registration_id BIGINT UNSIGNED NOT NULL,
  exam_type ENUM('written', 'practical', 'retest') NOT NULL,
  exam_date DATE NOT NULL,
  requested_by CHAR(36) NOT NULL,
  requested_at DATETIME NOT NULL,
  status ENUM('sending', 'accepted', 'rejected', 'unknown') NOT NULL,
  provider_reference VARCHAR(128),
  completed_at DATETIME,
  PRIMARY KEY (registration_id, exam_type, exam_date),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (requested_by) REFERENCES staff_accounts(id)
);
