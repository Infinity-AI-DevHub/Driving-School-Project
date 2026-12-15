ALTER TABLE training_slots
  ADD COLUMN capacity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  ADD COLUMN cancelled_at DATETIME,
  ADD COLUMN moved_at DATETIME,
  ADD COLUMN open_starts_at DATETIME GENERATED ALWAYS AS (IF(cancelled_at IS NULL, starts_at, NULL)) STORED,
  ADD CONSTRAINT training_slot_capacity CHECK (capacity BETWEEN 1 AND 30),
  ADD UNIQUE INDEX training_instructor_open_hour (instructor_id, open_starts_at);

ALTER TABLE training_slots DROP INDEX instructor_id;

ALTER TABLE training_bookings ADD INDEX training_slot_bookings (slot_id);
ALTER TABLE training_bookings DROP INDEX slot_id;

CREATE TABLE IF NOT EXISTS training_schedule_changes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slot_id CHAR(36) NOT NULL,
  booking_id CHAR(36),
  moved_to_slot_id CHAR(36),
  old_starts_at DATETIME NOT NULL,
  new_starts_at DATETIME,
  staff_id CHAR(36),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (slot_id) REFERENCES training_slots(id),
  FOREIGN KEY (booking_id) REFERENCES training_bookings(id),
  FOREIGN KEY (moved_to_slot_id) REFERENCES training_slots(id),
  FOREIGN KEY (staff_id) REFERENCES staff_accounts(id),
  INDEX (booking_id, id)
);
