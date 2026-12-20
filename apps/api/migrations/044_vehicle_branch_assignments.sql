CREATE TABLE IF NOT EXISTS fleet_vehicle_branches (
  vehicle_id CHAR(36) NOT NULL,
  branch_id CHAR(36) NOT NULL,
  PRIMARY KEY (vehicle_id,branch_id),
  INDEX fleet_branch_vehicles (branch_id,vehicle_id),
  FOREIGN KEY (vehicle_id) REFERENCES fleet_vehicles(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
);
