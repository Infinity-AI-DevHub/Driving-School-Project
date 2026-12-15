CREATE TABLE IF NOT EXISTS learner_dmt_cases (
  registration_id BIGINT UNSIGNED PRIMARY KEY,
  revision INT UNSIGNED NOT NULL,
  paperwork ENUM('Preparing','Submitted','Accepted') NOT NULL,
  follow_up_on DATE,
  follow_up_note VARCHAR(500) NOT NULL,
  licence_number VARCHAR(64),
  licence_issued_on DATE,
  updated_by CHAR(36) NOT NULL,
  updated_at DATETIME NOT NULL,
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (updated_by) REFERENCES staff_accounts(id),
  CHECK ((licence_number IS NULL) = (licence_issued_on IS NULL))
);

ALTER TABLE learner_sms_dispatches MODIFY requested_by CHAR(36) NULL;
