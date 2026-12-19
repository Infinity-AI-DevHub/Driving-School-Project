ALTER TABLE learner_document_checklist
  MODIFY COLUMN document_type ENUM('photos','birth_certificate','nic_copy','licence_copy','medical_certificate','gs_certificate','service_letter') NOT NULL;

CREATE TABLE IF NOT EXISTS learner_document_evidence (
  registration_id BIGINT UNSIGNED NOT NULL,
  document_type ENUM('photos','birth_certificate','nic_copy','licence_copy','medical_certificate','gs_certificate','service_letter') NOT NULL,
  page SMALLINT UNSIGNED NOT NULL,
  jpeg BLOB NOT NULL,
  recorded_by CHAR(36) NOT NULL,
  recorded_at DATETIME NOT NULL,
  PRIMARY KEY (registration_id,document_type,page),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (recorded_by) REFERENCES staff_accounts(id),
  CHECK (page BETWEEN 1 AND 12)
);
