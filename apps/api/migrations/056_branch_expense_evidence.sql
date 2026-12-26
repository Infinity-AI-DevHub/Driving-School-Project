SET @expense_vehicle_ddl = IF(EXISTS(SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='finance_entries' AND COLUMN_NAME='expense_vehicle_id'),
  'DO 0','ALTER TABLE finance_entries ADD COLUMN expense_vehicle_id CHAR(36) NULL, ADD FOREIGN KEY (expense_vehicle_id) REFERENCES fleet_vehicles(id)');
PREPARE expense_stmt FROM @expense_vehicle_ddl;
EXECUTE expense_stmt;
DEALLOCATE PREPARE expense_stmt;

SET @fuel_receipt_ddl = IF(EXISTS(SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='fleet_fuel' AND COLUMN_NAME='receipt_jpeg'),
  'DO 0','ALTER TABLE fleet_fuel ADD COLUMN receipt_jpeg MEDIUMBLOB NULL');
PREPARE expense_stmt FROM @fuel_receipt_ddl;
EXECUTE expense_stmt;
DEALLOCATE PREPARE expense_stmt;

SET @maintenance_receipt_ddl = IF(EXISTS(SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='fleet_maintenance' AND COLUMN_NAME='receipt_jpeg'),
  'DO 0','ALTER TABLE fleet_maintenance ADD COLUMN receipt_jpeg MEDIUMBLOB NULL');
PREPARE expense_stmt FROM @maintenance_receipt_ddl;
EXECUTE expense_stmt;
DEALLOCATE PREPARE expense_stmt;
