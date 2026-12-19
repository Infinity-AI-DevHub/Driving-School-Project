CREATE TABLE IF NOT EXISTS learning_catalog (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind ENUM('category','theory','practical','exam') NOT NULL,
  medium ENUM('en','si','ta') NOT NULL,
  title VARCHAR(180) NOT NULL,
  published BOOLEAN NOT NULL,
  content JSON NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  INDEX learning_visibility (kind,medium,published,id)
) AUTO_INCREMENT=1000;

CREATE TABLE IF NOT EXISTS learning_media (
  id CHAR(36) PRIMARY KEY,
  mime VARCHAR(24) NOT NULL,
  bytes MEDIUMBLOB NOT NULL
);

ALTER TABLE student_lecture_progress MODIFY lecture_id INT UNSIGNED NOT NULL;
ALTER TABLE student_mock_attempts MODIFY paper_number INT UNSIGNED NOT NULL,
  ADD COLUMN authored_paper JSON NULL;
