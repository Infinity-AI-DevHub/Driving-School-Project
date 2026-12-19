CREATE TABLE IF NOT EXISTS fleet_gps_assignments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id CHAR(36) NOT NULL,
  device_id VARCHAR(20) NOT NULL,
  linked_at DATETIME(3) NOT NULL,
  unlinked_at DATETIME(3),
  active_vehicle CHAR(36) GENERATED ALWAYS AS (IF(unlinked_at IS NULL,RTRIM(vehicle_id),NULL)) STORED UNIQUE,
  active_device VARCHAR(20) GENERATED ALWAYS AS (IF(unlinked_at IS NULL,device_id,NULL)) STORED UNIQUE,
  baseline_km DECIMAL(13,3) NOT NULL,
  gained_meters DECIMAL(15,3) NOT NULL DEFAULT 0,
  last_counter_m DECIMAL(15,3),
  counter_fix DATETIME(3),
  last_fix DATETIME(3),
  last_position JSON,
  device_status VARCHAR(40),
  INDEX (vehicle_id,linked_at),
  FOREIGN KEY (vehicle_id) REFERENCES fleet_vehicles(id)
);
