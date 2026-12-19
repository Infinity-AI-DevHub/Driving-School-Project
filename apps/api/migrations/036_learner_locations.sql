CREATE TABLE IF NOT EXISTS learner_marketing_locations (
  registration_id BIGINT UNSIGNED PRIMARY KEY,
  latitude DECIMAL(8,5) NOT NULL,
  longitude DECIMAL(8,5) NOT NULL,
  confirmed_by CHAR(36) NOT NULL,
  confirmed_at DATETIME NOT NULL,
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (confirmed_by) REFERENCES staff_accounts(id),
  CHECK (latitude BETWEEN 5.8 AND 10 AND longitude BETWEEN 79.4 AND 82)
);
