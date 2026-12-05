CREATE TABLE IF NOT EXISTS vehicle_handover_expenses (
  id CHAR(36) PRIMARY KEY,
  handover_id CHAR(36) NOT NULL,
  kind ENUM('Fuel','Maintenance','Repair','Parking','Toll','Other') NOT NULL,
  description VARCHAR(250) NOT NULL,
  amount_lkr DECIMAL(12,2) NOT NULL,
  receipt_jpeg BLOB NOT NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX (handover_id, created_at),
  FOREIGN KEY (handover_id) REFERENCES vehicle_handovers(id),
  FOREIGN KEY (created_by) REFERENCES staff_accounts(id),
  CHECK (amount_lkr > 0)
);
