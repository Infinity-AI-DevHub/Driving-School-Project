CREATE TABLE IF NOT EXISTS learner_dmt_updates (
  id CHAR(36) PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  kind ENUM('exam','case','custom') NOT NULL,
  revision INT UNSIGNED NULL,
  title VARCHAR(160) NOT NULL,
  details JSON NOT NULL,
  notify_student BOOLEAN NOT NULL,
  recorded_by CHAR(36) NOT NULL,
  recorded_at DATETIME(3) NOT NULL,
  UNIQUE (registration_id,kind,revision),
  INDEX dmt_update_history (registration_id,recorded_at,id),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (recorded_by) REFERENCES staff_accounts(id)
);
CREATE TABLE IF NOT EXISTS learner_dmt_update_evidence (
  update_id CHAR(36) NOT NULL,
  page SMALLINT UNSIGNED NOT NULL,
  jpeg BLOB NOT NULL,
  PRIMARY KEY (update_id,page),
  FOREIGN KEY (update_id) REFERENCES learner_dmt_updates(id)
);
CREATE TABLE IF NOT EXISTS learner_dmt_notification_preferences (
  registration_id BIGINT UNSIGNED NOT NULL,
  exam_type ENUM('written','practical','retest') NOT NULL,
  exam_date DATE NOT NULL,
  enabled BOOLEAN NOT NULL,
  PRIMARY KEY (registration_id,exam_type,exam_date),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id)
);
