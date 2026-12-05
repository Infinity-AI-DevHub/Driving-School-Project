CREATE TABLE IF NOT EXISTS student_accounts (
  registration_id BIGINT UNSIGNED PRIMARY KEY,
  mobile CHAR(11) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id)
);

CREATE TABLE IF NOT EXISTS student_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX (expires_at),
  FOREIGN KEY (registration_id) REFERENCES student_accounts(registration_id) ON DELETE CASCADE
);
