CREATE TABLE IF NOT EXISTS sms_campaigns (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (actor_id) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS sms_outbox (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_key VARCHAR(190) NOT NULL UNIQUE,
  category VARCHAR(40) NOT NULL,
  campaign_id CHAR(36),
  registration_id BIGINT UNSIGNED,
  recipient VARCHAR(16),
  message VARCHAR(480) NOT NULL,
  due_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  booking_id CHAR(36),
  expected_start DATETIME,
  expected_cancelled BOOLEAN,
  status ENUM('pending','sending','accepted','rejected','unknown','skipped') NOT NULL DEFAULT 'pending',
  provider_reference VARCHAR(128),
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (status,due_at,id),
  INDEX (campaign_id),
  FOREIGN KEY (campaign_id) REFERENCES sms_campaigns(id)
);
