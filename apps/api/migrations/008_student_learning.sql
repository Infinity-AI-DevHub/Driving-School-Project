CREATE TABLE IF NOT EXISTS student_lecture_progress (
  registration_id BIGINT UNSIGNED NOT NULL,
  lecture_id TINYINT UNSIGNED NOT NULL,
  active_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  last_seen DATETIME NOT NULL,
  read_at DATETIME NULL,
  PRIMARY KEY (registration_id, lecture_id),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id)
);

CREATE TABLE IF NOT EXISTS student_mock_attempts (
  id CHAR(36) PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  paper_number TINYINT UNSIGNED NOT NULL,
  medium ENUM('en','si','ta') NOT NULL,
  started_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  answers JSON NOT NULL,
  submitted_at DATETIME NULL,
  score TINYINT UNSIGNED NULL,
  INDEX registration_attempts (registration_id, started_at),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id)
);

CREATE TABLE IF NOT EXISTS student_lesson_requests (
  registration_id BIGINT UNSIGNED NOT NULL,
  requested_day DATE NOT NULL,
  requested_by_student_at DATETIME NOT NULL,
  PRIMARY KEY (registration_id, requested_day),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id)
);
