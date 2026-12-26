CREATE TABLE IF NOT EXISTS account_password_recoveries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  audience ENUM('staff','student') NOT NULL,
  account_id VARCHAR(36) NOT NULL,
  occurred_at DATETIME NOT NULL,
  INDEX recovery_account (audience,account_id,occurred_at)
);

CREATE TABLE IF NOT EXISTS instructor_vehicle_classes (
  staff_id CHAR(36) NOT NULL,
  class_code VARCHAR(16) NOT NULL,
  PRIMARY KEY (staff_id,class_code),
  FOREIGN KEY (staff_id) REFERENCES staff_accounts(id) ON DELETE CASCADE,
  FOREIGN KEY (class_code) REFERENCES pricing_vehicle_classes(code)
);

INSERT IGNORE INTO instructor_vehicle_classes (staff_id,class_code)
SELECT DISTINCT a.id,c.code FROM training_assignments t
JOIN staff_accounts a ON a.id=t.instructor_id AND a.role='instructor'
JOIN pricing_vehicle_classes c ON BINARY c.code=BINARY t.class_code;
