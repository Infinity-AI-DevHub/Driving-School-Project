CREATE TABLE gps_report_schedule (
  id TINYINT UNSIGNED PRIMARY KEY,
  enabled BOOLEAN NOT NULL,
  updated_by CHAR(36) NOT NULL,
  updated_at DATETIME NOT NULL,
  FOREIGN KEY (updated_by) REFERENCES staff_accounts(id)
);

CREATE TABLE gps_scheduled_reports (
  report_day DATE PRIMARY KEY,
  generated_at DATETIME NOT NULL,
  summary JSON NOT NULL
);
