ALTER TABLE fleet_vehicles
  MODIFY branch_id CHAR(36) NULL,
  MODIFY make VARCHAR(60) NULL,
  MODIFY model VARCHAR(60) NULL,
  MODIFY vehicle_class VARCHAR(32) NULL,
  MODIFY fuel_type ENUM('Petrol','Diesel','Hybrid','Electric','Other') NULL,
  MODIFY starting_odometer INT UNSIGNED NULL;

ALTER TABLE fleet_gps_assignments MODIFY baseline_km DECIMAL(13,3) NULL;
