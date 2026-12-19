CREATE TABLE IF NOT EXISTS training_manual_sessions (
  id CHAR(36) PRIMARY KEY,
  slot_id CHAR(36) NOT NULL,
  recorded_by CHAR(36) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  recorded_at DATETIME NOT NULL,
  FOREIGN KEY (slot_id) REFERENCES training_slots(id),
  FOREIGN KEY (recorded_by) REFERENCES staff_accounts(id)
);
CREATE TABLE IF NOT EXISTS training_manual_entries (
  booking_id CHAR(36) PRIMARY KEY,
  session_id CHAR(36) NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES training_bookings(id),
  FOREIGN KEY (session_id) REFERENCES training_manual_sessions(id)
);
