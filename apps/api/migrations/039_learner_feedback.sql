CREATE TABLE IF NOT EXISTS learner_feedback (
  id CHAR(36) PRIMARY KEY,
  registration_id BIGINT UNSIGNED NOT NULL,
  category ENUM('Complaint','Suggestion','Question','Other') NOT NULL,
  subject VARCHAR(160) NOT NULL,
  context_kind ENUM('practical','theory','mock') NULL,
  context_id VARCHAR(36) NULL,
  context_snapshot JSON NULL,
  status ENUM('Open','In review','Resolved') NOT NULL DEFAULT 'Open',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  INDEX feedback_registration (registration_id,updated_at,id),
  INDEX feedback_queue (status,updated_at,id),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id)
);
CREATE TABLE IF NOT EXISTS learner_feedback_messages (
  id CHAR(36) PRIMARY KEY,
  feedback_id CHAR(36) NOT NULL,
  author ENUM('student','owner') NOT NULL,
  owner_id CHAR(36) NULL,
  body VARCHAR(5000) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX feedback_conversation (feedback_id,created_at,id),
  FOREIGN KEY (feedback_id) REFERENCES learner_feedback(id),
  FOREIGN KEY (owner_id) REFERENCES staff_accounts(id),
  CHECK ((author='owner' AND owner_id IS NOT NULL) OR (author='student' AND owner_id IS NULL))
);
