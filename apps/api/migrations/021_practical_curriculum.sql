CREATE TABLE IF NOT EXISTS practical_curricula (
  class_code VARCHAR(16) NOT NULL,
  revision INT UNSIGNED NOT NULL,
  topics JSON NOT NULL,
  updated_by CHAR(36) NOT NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (class_code, revision),
  FOREIGN KEY (class_code) REFERENCES pricing_vehicle_classes(code),
  FOREIGN KEY (updated_by) REFERENCES staff_accounts(id)
);
