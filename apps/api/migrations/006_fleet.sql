CREATE TABLE IF NOT EXISTS fleet_vehicles (
  id CHAR(36) PRIMARY KEY,
  branch_id CHAR(36) NOT NULL,
  registration_plate VARCHAR(24) NOT NULL,
  plate_key VARCHAR(24) NOT NULL UNIQUE,
  make VARCHAR(60) NOT NULL,
  model VARCHAR(60) NOT NULL,
  vehicle_class VARCHAR(32) NOT NULL,
  fuel_type ENUM('Petrol', 'Diesel', 'Hybrid', 'Electric', 'Other') NOT NULL,
  starting_odometer INT UNSIGNED NOT NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX fleet_branch (branch_id, registration_plate),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (created_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS fleet_maintenance (
  id CHAR(36) PRIMARY KEY,
  vehicle_id CHAR(36) NOT NULL,
  kind ENUM('Maintenance', 'Repair') NOT NULL,
  description VARCHAR(500) NOT NULL,
  due_date DATE NOT NULL,
  status ENUM('Scheduled', 'In service', 'Completed', 'Cancelled') NOT NULL,
  completed_on DATE,
  odometer INT UNSIGNED,
  cost DECIMAL(12, 2),
  receipt_reference VARCHAR(100),
  created_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX vehicle_maintenance (vehicle_id, due_date, id),
  FOREIGN KEY (vehicle_id) REFERENCES fleet_vehicles(id),
  FOREIGN KEY (created_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS fleet_fuel (
  id CHAR(36) PRIMARY KEY,
  vehicle_id CHAR(36) NOT NULL,
  filled_on DATE NOT NULL,
  odometer INT UNSIGNED NOT NULL,
  litres DECIMAL(8, 3) NOT NULL,
  total_cost DECIMAL(12, 2) NOT NULL,
  notes VARCHAR(500),
  receipt_reference VARCHAR(100),
  created_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX vehicle_fuel (vehicle_id, filled_on, id),
  FOREIGN KEY (vehicle_id) REFERENCES fleet_vehicles(id),
  FOREIGN KEY (created_by) REFERENCES staff_accounts(id)
);
