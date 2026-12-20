CREATE TABLE IF NOT EXISTS learning_translation_jobs (
  source_id INT UNSIGNED PRIMARY KEY,
  source_revision INT UNSIGNED NOT NULL,
  status ENUM('queued','running','completed','failed') NOT NULL,
  error_message VARCHAR(250),
  requested_by CHAR(36) NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX translation_queue (status,updated_at),
  FOREIGN KEY (source_id) REFERENCES learning_catalog(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS learning_translation_links (
  source_id INT UNSIGNED NOT NULL,
  target_id INT UNSIGNED NOT NULL UNIQUE,
  medium ENUM('en','si','ta') NOT NULL,
  PRIMARY KEY (source_id, medium),
  FOREIGN KEY (source_id) REFERENCES learning_catalog(id) ON DELETE CASCADE,
  FOREIGN KEY (target_id) REFERENCES learning_catalog(id) ON DELETE CASCADE
);
