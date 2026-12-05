CREATE TABLE IF NOT EXISTS learner_dmt_revisions (
  registration_id BIGINT UNSIGNED NOT NULL,
  revision INT UNSIGNED NOT NULL,
  details JSON NOT NULL,
  recorded_by CHAR(36) NOT NULL,
  recorded_at DATETIME NOT NULL,
  PRIMARY KEY (registration_id, revision),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (recorded_by) REFERENCES staff_accounts(id)
);
