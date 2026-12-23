CREATE TABLE IF NOT EXISTS practical_topic_catalogues (
  revision INT UNSIGNED PRIMARY KEY,
  catalogue JSON,
  updated_by CHAR(36),
  updated_at DATETIME,
  FOREIGN KEY (updated_by) REFERENCES staff_accounts(id)
);
-- A permanent row serializes catalogue edits and lesson topic validation.
INSERT IGNORE INTO practical_topic_catalogues (revision) VALUES (0);
