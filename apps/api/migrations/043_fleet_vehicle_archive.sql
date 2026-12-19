ALTER TABLE fleet_vehicles
  ADD COLUMN archived_at DATETIME(3) NULL,
  ADD COLUMN active_plate_key VARCHAR(24) GENERATED ALWAYS AS (IF(archived_at IS NULL,plate_key,NULL)) STORED,
  ADD UNIQUE INDEX fleet_active_plate (active_plate_key),
  ADD INDEX fleet_plate_history (plate_key,archived_at),
  DROP INDEX plate_key;
