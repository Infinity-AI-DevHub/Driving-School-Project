CREATE TABLE IF NOT EXISTS finance_accounts (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  kind ENUM('cash','bank','clearing') NOT NULL,
  branch_id CHAR(36),
  opened_on DATE NOT NULL,
  opening_cents BIGINT NOT NULL,
  created_by CHAR(36) NOT NULL,
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (created_by) REFERENCES staff_accounts(id)
);

CREATE TABLE IF NOT EXISTS finance_categories (
  code VARCHAR(40) PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  direction ENUM('in','out') NOT NULL
);

INSERT IGNORE INTO finance_categories VALUES
 ('tuition','Learner payments','in'),('extra_training','Extra training','in'),
 ('hourly_training','Hourly training','in'),('other_income','Other income','in'),
 ('funding','Owner funding','in'),('financing','Loan proceeds','in'),
 ('fuel','Fuel','out'),('maintenance','Maintenance','out'),('repair','Repairs','out'),
 ('parking','Parking','out'),('toll','Tolls','out'),('vehicle_other','Other vehicle expenses','out'),
 ('wages','Net payroll','out'),('epf','EPF remittances','out'),('etf','ETF remittances','out'),('apit','APIT remittances','out'),
 ('rent','Rent','out'),('utilities','Utilities','out'),('office','Office expenses','out'),
 ('advertising','Advertising','out'),('insurance','Insurance','out'),('government','Government payments','out'),
 ('equipment','Equipment and vehicles','out'),('refund','Refunds','out'),('loan_repayment','Loan repayments','out'),
 ('drawings','Owner withdrawals','out'),('other_expense','Other expenses','out');

CREATE TABLE IF NOT EXISTS finance_bills (
  id CHAR(36) PRIMARY KEY,
  branch_id CHAR(36),
  category VARCHAR(40) NOT NULL,
  supplier VARCHAR(150) NOT NULL,
  invoice VARCHAR(120) NOT NULL,
  description VARCHAR(250) NOT NULL,
  issued_on DATE NOT NULL,
  due_on DATE NOT NULL,
  amount_cents BIGINT UNSIGNED NOT NULL,
  created_by CHAR(36) NOT NULL,
  voided_at DATETIME,
  UNIQUE KEY finance_supplier_invoice (supplier,invoice),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (category) REFERENCES finance_categories(code),
  FOREIGN KEY (created_by) REFERENCES staff_accounts(id),
  CHECK (amount_cents > 0 AND due_on >= issued_on)
);

CREATE TABLE IF NOT EXISTS finance_entries (
  id CHAR(36) PRIMARY KEY,
  entry_date DATE NOT NULL,
  branch_id CHAR(36),
  direction ENUM('in','out','transfer') NOT NULL,
  category VARCHAR(40),
  account_id CHAR(36) NOT NULL,
  destination_id CHAR(36),
  amount_cents BIGINT UNSIGNED NOT NULL,
  description VARCHAR(250) NOT NULL,
  reference VARCHAR(150) NOT NULL,
  counterparty VARCHAR(150) NOT NULL,
  receipt_jpeg MEDIUMBLOB,
  request_hash CHAR(64) NOT NULL,
  bill_id CHAR(36),
  reverses_id CHAR(36) UNIQUE,
  refund_receipt BIGINT UNSIGNED,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX finance_entry_date (entry_date,id),
  INDEX finance_entry_bill (bill_id),
  INDEX finance_entry_refund (refund_receipt),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (category) REFERENCES finance_categories(code),
  FOREIGN KEY (account_id) REFERENCES finance_accounts(id),
  FOREIGN KEY (destination_id) REFERENCES finance_accounts(id),
  FOREIGN KEY (bill_id) REFERENCES finance_bills(id),
  FOREIGN KEY (reverses_id) REFERENCES finance_entries(id),
  FOREIGN KEY (refund_receipt) REFERENCES learner_payments(receipt_number),
  FOREIGN KEY (created_by) REFERENCES staff_accounts(id),
  CHECK (amount_cents > 0),
  CHECK ((direction='transfer' AND destination_id IS NOT NULL AND destination_id<>account_id AND category IS NULL)
    OR (direction<>'transfer' AND destination_id IS NULL AND category IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS finance_matches (
  source VARCHAR(20) NOT NULL,
  source_id VARCHAR(65) NOT NULL,
  account_id CHAR(36) NOT NULL,
  settled_on DATE NOT NULL,
  amount_cents BIGINT UNSIGNED NOT NULL,
  statement_reference VARCHAR(150),
  reconciled_on DATE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  updated_by CHAR(36) NOT NULL,
  PRIMARY KEY (source,source_id),
  FOREIGN KEY (account_id) REFERENCES finance_accounts(id),
  FOREIGN KEY (updated_by) REFERENCES staff_accounts(id),
  CHECK ((statement_reference IS NULL) = (reconciled_on IS NULL))
);

CREATE TABLE IF NOT EXISTS finance_audit (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_id CHAR(36) NOT NULL,
  action VARCHAR(32) NOT NULL,
  source VARCHAR(20) NOT NULL,
  source_id VARCHAR(65) NOT NULL,
  occurred_at DATETIME NOT NULL,
  FOREIGN KEY (actor_id) REFERENCES staff_accounts(id)
);

SET @finance_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
  AND TABLE_NAME='fleet_fuel' AND COLUMN_NAME='finance_branch_id'),
  'DO 0','ALTER TABLE fleet_fuel ADD COLUMN finance_branch_id CHAR(36) NULL');
PREPARE finance_migration FROM @finance_ddl;
EXECUTE finance_migration;
DEALLOCATE PREPARE finance_migration;
SET @finance_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
  AND TABLE_NAME='fleet_maintenance' AND COLUMN_NAME='finance_branch_id'),
  'DO 0','ALTER TABLE fleet_maintenance ADD COLUMN finance_branch_id CHAR(36) NULL');
PREPARE finance_migration FROM @finance_ddl;
EXECUTE finance_migration;
DEALLOCATE PREPARE finance_migration;
UPDATE fleet_fuel f JOIN fleet_vehicles v ON v.id=f.vehicle_id SET f.finance_branch_id=v.branch_id WHERE f.finance_branch_id IS NULL;
UPDATE fleet_maintenance m JOIN fleet_vehicles v ON v.id=m.vehicle_id SET m.finance_branch_id=v.branch_id WHERE m.status='Completed' AND m.finance_branch_id IS NULL;

SET NAMES utf8mb4 COLLATE utf8mb4_0900_ai_ci;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW finance_operational_movements AS
SELECT 'learner' AS source, CONCAT(p.receipt_number,':',COALESCE(s.part,1)) AS source_id,
  DATE(DATE_ADD(p.recorded_at,INTERVAL 330 MINUTE)) AS entry_date,
  r.branch_id, 'in' AS direction,'tuition' AS category,
  CAST(COALESCE(s.amount,p.amount_cents) AS UNSIGNED) AS amount_cents,
  CONCAT(p.kind,' · ',r.full_name) AS description,
  CONCAT('RC-',LPAD(p.receipt_number,GREATEST(6,LENGTH(p.receipt_number)),'0'),
    IF(COALESCE(s.reference COLLATE utf8mb4_0900_ai_ci,p.reference COLLATE utf8mb4_0900_ai_ci)='', '',CONCAT(' · ',COALESCE(s.reference COLLATE utf8mb4_0900_ai_ci,p.reference COLLATE utf8mb4_0900_ai_ci)))) AS reference,
  p.recorded_by AS actor, COALESCE(s.method COLLATE utf8mb4_0900_ai_ci,p.method COLLATE utf8mb4_0900_ai_ci) AS method, CAST(r.id AS CHAR) AS related_id,
  CAST(NULL AS CHAR(36)) AS vehicle_id, CAST(NULL AS CHAR(36)) AS handover_id,
  CAST(NULL AS CHAR(36)) AS receipt_expense, 1 AS received
FROM learner_payments p JOIN learner_registrations r ON r.id=p.registration_id
LEFT JOIN JSON_TABLE(p.split_details,'$[*]' COLUMNS (
  part FOR ORDINALITY, amount BIGINT PATH '$.amount', method VARCHAR(30) PATH '$.method',
  reference VARCHAR(100) PATH '$.reference'
)) s ON TRUE
UNION ALL
SELECT 'training',e.id,DATE(DATE_ADD(e.recorded_at,INTERVAL 330 MINUTE)),r.branch_id,'in','extra_training',
  CAST(ROUND(e.amount_lkr*100) AS UNSIGNED),CONCAT(r.full_name,' · ',e.class_code),e.receipt_reference,e.recorded_by,
  NULL,CAST(r.id AS CHAR),NULL,NULL,NULL,1
FROM training_extra_credits e JOIN learner_registrations r ON r.id=e.registration_id WHERE e.amount_lkr>0
UNION ALL
SELECT 'fuel',f.id,f.filled_on,COALESCE(h.branch_id,f.finance_branch_id),'out','fuel',
  CAST(ROUND(f.total_cost*100) AS UNSIGNED),CONCAT(v.registration_plate,' · ',f.litres,' L'),COALESCE(f.receipt_reference,''),f.created_by,
  NULL,NULL,v.id,h.id,l.expense_id,0
FROM fleet_fuel f JOIN fleet_vehicles v ON v.id=f.vehicle_id
LEFT JOIN vehicle_handover_fleet_links l ON l.fuel_id=f.id
LEFT JOIN vehicle_handover_expenses e ON e.id=l.expense_id LEFT JOIN vehicle_handovers h ON h.id=e.handover_id
WHERE f.total_cost>0
UNION ALL
SELECT 'maintenance',m.id,m.completed_on,COALESCE(h.branch_id,m.finance_branch_id),'out',IF(m.kind='Repair','repair','maintenance'),
  CAST(ROUND(m.cost*100) AS UNSIGNED),CONCAT(v.registration_plate,' · ',m.description),COALESCE(m.receipt_reference,''),m.created_by,
  NULL,NULL,v.id,h.id,l.expense_id,0
FROM fleet_maintenance m JOIN fleet_vehicles v ON v.id=m.vehicle_id
LEFT JOIN vehicle_handover_fleet_links l ON l.maintenance_id=m.id
LEFT JOIN vehicle_handover_expenses e ON e.id=l.expense_id LEFT JOIN vehicle_handovers h ON h.id=e.handover_id
WHERE m.status='Completed' AND m.completed_on IS NOT NULL AND m.cost>0
UNION ALL
SELECT 'handover',e.id,DATE(DATE_ADD(e.created_at,INTERVAL 330 MINUTE)),h.branch_id,'out',
  CASE e.kind WHEN 'Other' THEN 'vehicle_other' ELSE LOWER(e.kind) END,
  CAST(ROUND(e.amount_lkr*100) AS UNSIGNED),CONCAT(v.registration_plate,' · ',e.description),'',e.created_by,
  NULL,NULL,v.id,h.id,e.id,0
FROM vehicle_handover_expenses e JOIN vehicle_handovers h ON h.id=e.handover_id JOIN fleet_vehicles v ON v.id=h.vehicle_id
LEFT JOIN vehicle_handover_fleet_links l ON l.expense_id=e.id WHERE l.expense_id IS NULL
UNION ALL
SELECT 'payroll',p.id,DATE(DATE_ADD(p.paid_at,INTERVAL 330 MINUTE)),NULL,'out','wages',
  CAST(SUM(j.amount) AS UNSIGNED),CONCAT('Payroll · ',p.pay_month),p.payment_reference,p.updated_by,
  NULL,p.pay_month,NULL,NULL,NULL,1
FROM hr_payroll p CROSS JOIN JSON_TABLE(p.snapshot,'$.lines[*]' COLUMNS (amount BIGINT PATH '$.pay.net')) j
WHERE p.status='paid' GROUP BY p.id,p.paid_at,p.pay_month,p.payment_reference,p.updated_by HAVING SUM(j.amount)>0;

CREATE OR REPLACE SQL SECURITY INVOKER VIEW finance_movements AS
SELECT o.source,o.source_id,o.entry_date,COALESCE(IF(m.active,m.settled_on,NULL),o.entry_date) AS effective_date,
  o.branch_id,o.direction,o.category,o.amount_cents,o.description,o.reference,o.actor,o.method,
  o.related_id,o.vehicle_id,o.handover_id,o.receipt_expense,NULL AS manual_receipt,
  IF(m.active,m.account_id,NULL) AS account_id,IF(o.direction='in',1,-1) AS polarity,
  (o.received=1 OR COALESCE(m.active,0)=1) AS settled,
  IF(m.active,m.statement_reference,NULL) AS statement_reference,IF(m.active,m.reconciled_on,NULL) AS reconciled_on,COALESCE(m.revision,0) AS revision,
  NULL AS bill_id,NULL AS reverses_id,NULL AS refund_receipt,0 AS reversed,COALESCE(m.active,0) AS matched
FROM finance_operational_movements o
LEFT JOIN finance_matches m ON m.source=o.source AND m.source_id=o.source_id AND m.amount_cents=o.amount_cents
UNION ALL
SELECT 'manual',IF(e.direction='transfer',CONCAT(e.id,':out'),e.id),e.entry_date,e.entry_date,
  IF(e.direction='transfer',a.branch_id,e.branch_id),e.direction,e.category,e.amount_cents,e.description,e.reference,e.created_by,
  NULL,e.counterparty,NULL,NULL,NULL,IF(e.receipt_jpeg IS NULL,NULL,e.id),e.account_id,IF(e.direction='in',1,-1),1,
  IF(m.active,m.statement_reference,NULL),IF(m.active,m.reconciled_on,NULL),COALESCE(m.revision,0),e.bill_id,e.reverses_id,e.refund_receipt,rv.id IS NOT NULL,COALESCE(m.active,0)
FROM finance_entries e JOIN finance_accounts a ON a.id=e.account_id
LEFT JOIN finance_entries rv ON rv.reverses_id=e.id
LEFT JOIN finance_matches m ON m.source='manual' AND m.source_id=IF(e.direction='transfer',CONCAT(e.id,':out'),e.id)
UNION ALL
SELECT 'manual',CONCAT(e.id,':in'),e.entry_date,e.entry_date,a.branch_id,e.direction,NULL,e.amount_cents,e.description,
  e.reference,e.created_by,NULL,e.counterparty,NULL,NULL,NULL,IF(e.receipt_jpeg IS NULL,NULL,e.id),e.destination_id,1,1,
  IF(m.active,m.statement_reference,NULL),IF(m.active,m.reconciled_on,NULL),COALESCE(m.revision,0),NULL,e.reverses_id,NULL,rv.id IS NOT NULL,COALESCE(m.active,0)
FROM finance_entries e JOIN finance_accounts a ON a.id=e.destination_id
LEFT JOIN finance_entries rv ON rv.reverses_id=e.id
LEFT JOIN finance_matches m ON m.source='manual' AND m.source_id=CONCAT(e.id,':in');

CREATE OR REPLACE SQL SECURITY INVOKER VIEW finance_bill_balances AS
SELECT b.*,COALESCE(p.paid,0) AS paid_cents,b.amount_cents-COALESCE(p.paid,0) AS balance_cents
FROM finance_bills b
LEFT JOIN (
  SELECT bill_id,SUM(IF(direction='out',amount_cents,-CAST(amount_cents AS SIGNED))) AS paid
  FROM finance_entries WHERE bill_id IS NOT NULL GROUP BY bill_id
) p ON p.bill_id=b.id;
