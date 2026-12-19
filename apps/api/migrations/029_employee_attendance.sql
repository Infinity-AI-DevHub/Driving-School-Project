CREATE TABLE IF NOT EXISTS attendance_kiosks (
  id CHAR(36) PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  branch_id CHAR(36) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  FOREIGN KEY (branch_id) REFERENCES branches(id)
);

CREATE TABLE IF NOT EXISTS attendance_kiosk_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  kiosk_id CHAR(36) NOT NULL,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (kiosk_id) REFERENCES attendance_kiosks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employee_shifts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  staff_id CHAR(36) NOT NULL,
  branch_id CHAR(36) NOT NULL,
  checked_in_at DATETIME(3) NOT NULL,
  checked_out_at DATETIME(3),
  check_in_kiosk CHAR(36) NOT NULL,
  check_out_kiosk CHAR(36),
  active_staff CHAR(36) GENERATED ALWAYS AS (IF(checked_out_at IS NULL,RTRIM(staff_id),NULL)) STORED,
  UNIQUE KEY one_active_employee_shift (active_staff),
  INDEX employee_shift_history (staff_id, id),
  FOREIGN KEY (staff_id) REFERENCES staff_accounts(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (check_in_kiosk) REFERENCES attendance_kiosks(id),
  FOREIGN KEY (check_out_kiosk) REFERENCES attendance_kiosks(id),
  CHECK (checked_out_at IS NULL OR checked_out_at >= checked_in_at)
);
