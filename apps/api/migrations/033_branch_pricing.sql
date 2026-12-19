ALTER TABLE pricing_training_packages
  ADD COLUMN discount_percent DECIMAL(5,2) NULL,
  ADD CHECK (discount_percent IS NULL OR (discount_percent BETWEEN 0 AND 100 AND discount=0));

CREATE TABLE IF NOT EXISTS pricing_branch_packages (
  branch_id CHAR(36) NOT NULL,
  package_id VARCHAR(60) NOT NULL,
  training_charge INT UNSIGNED NOT NULL,
  government_charge INT UNSIGNED NOT NULL,
  discount INT UNSIGNED NOT NULL DEFAULT 0,
  discount_percent DECIMAL(5,2) NULL,
  PRIMARY KEY (branch_id,package_id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (package_id) REFERENCES pricing_training_packages(id),
  CHECK (discount <= training_charge),
  CHECK (discount_percent IS NULL OR (discount_percent BETWEEN 0 AND 100 AND discount=0))
);

CREATE TABLE IF NOT EXISTS pricing_branch_hourly (
  branch_id CHAR(36) NOT NULL,
  rate_id VARCHAR(24) NOT NULL,
  hourly_charge INT UNSIGNED NOT NULL,
  PRIMARY KEY (branch_id,rate_id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (rate_id) REFERENCES pricing_hourly_rates(id)
);
