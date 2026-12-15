ALTER TABLE learner_payments
  MODIFY COLUMN method ENUM('Cash','Card','Bank transfer','Split') NOT NULL,
  ADD COLUMN split_details JSON NULL;

CREATE TABLE IF NOT EXISTS learner_payment_plans (
  registration_id BIGINT UNSIGNED NOT NULL,
  revision INT UNSIGNED NOT NULL,
  baseline_paid_cents BIGINT UNSIGNED NOT NULL,
  schedule JSON NOT NULL,
  recorded_by CHAR(36) NOT NULL,
  recorded_at DATETIME NOT NULL,
  PRIMARY KEY (registration_id, revision),
  FOREIGN KEY (registration_id) REFERENCES learner_registrations(id),
  FOREIGN KEY (recorded_by) REFERENCES staff_accounts(id)
);
