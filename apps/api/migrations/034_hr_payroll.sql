CREATE TABLE IF NOT EXISTS hr_payroll_policies (
  effective_month CHAR(7) PRIMARY KEY,
  settings JSON NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  updated_by CHAR(36) NOT NULL,
  FOREIGN KEY (updated_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS hr_employee_pay (
  staff_id CHAR(36) NOT NULL,
  effective_month CHAR(7) NOT NULL,
  settings JSON NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  updated_by CHAR(36) NOT NULL,
  PRIMARY KEY (staff_id, effective_month),
  FOREIGN KEY (staff_id) REFERENCES staff_accounts(id),
  FOREIGN KEY (updated_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS hr_payroll (
  id CHAR(36) PRIMARY KEY,
  pay_month CHAR(7) NOT NULL UNIQUE,
  status ENUM('draft','finalized','paid') NOT NULL DEFAULT 'draft',
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  snapshot JSON NOT NULL,
  updated_by CHAR(36) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finalized_at DATETIME,
  paid_at DATETIME,
  payment_reference VARCHAR(160),
  FOREIGN KEY (updated_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS hr_payroll_audit (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_id CHAR(36) NOT NULL,
  pay_month CHAR(7) NOT NULL,
  subject_id CHAR(36),
  action VARCHAR(32) NOT NULL,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (pay_month, id),
  FOREIGN KEY (actor_id) REFERENCES staff_accounts(id)
);
