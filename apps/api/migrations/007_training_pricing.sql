CREATE TABLE IF NOT EXISTS pricing_vehicle_classes (
  code VARCHAR(16) PRIMARY KEY,
  label VARCHAR(100) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS pricing_training_packages (
  id VARCHAR(60) PRIMARY KEY,
  label VARCHAR(140) NOT NULL,
  lesson_plan JSON NOT NULL,
  training_charge INT UNSIGNED NOT NULL,
  government_charge INT UNSIGNED NOT NULL,
  discount INT UNSIGNED NOT NULL DEFAULT 0,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (discount <= training_charge)
);

CREATE TABLE IF NOT EXISTS pricing_hourly_rates (
  id VARCHAR(24) PRIMARY KEY,
  label VARCHAR(100) NOT NULL,
  hourly_charge INT UNSIGNED NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO pricing_vehicle_classes (code, label) VALUES
 ('A','Motorcycle'), ('B1','Threewheel'), ('B','Car/Van (Manual)'),
 ('B (Auto)','Car (Auto)'), ('D','Bus'), ('CE','Primemover')
 ON DUPLICATE KEY UPDATE code = pricing_vehicle_classes.code;

INSERT INTO pricing_hourly_rates (id, label, hourly_charge) VALUES
 ('car','Car',3500), ('bus','Bus',6000), ('primemover','Primemover',12500)
 ON DUPLICATE KEY UPDATE id = pricing_hourly_rates.id;

INSERT INTO pricing_training_packages
 (id, label, lesson_plan, training_charge, government_charge, discount) VALUES
 ('a-2', 'Motorcycle', '[{"code":"A","lessons":2}]', 8100, 3250, 1000),
 ('a-15', 'Motorcycle', '[{"code":"A","lessons":15}]', 12400, 3250, 1200),
 ('b1-2', 'Threewheel', '[{"code":"B1","lessons":2}]', 9300, 3750, 1000),
 ('b1-15', 'Threewheel', '[{"code":"B1","lessons":15}]', 14100, 3750, 1400),
 ('b-van-5', 'Van (Manual)', '[{"code":"B","lessons":5}]', 12200, 3750, 1200),
 ('b-van-15', 'Van (Manual)', '[{"code":"B","lessons":15}]', 20000, 3750, 2000),
 ('b-auto-5', 'Car (Auto)', '[{"code":"B (Auto)","lessons":5}]', 16500, 3750, 1600),
 ('b-auto-15', 'Car (Auto)', '[{"code":"B (Auto)","lessons":15}]', 24000, 3750, 2400),
 ('a-b1-2-2', 'Motorcycle + Threewheel', '[{"code":"A","lessons":2},{"code":"B1","lessons":2}]', 15600, 4750, 1600),
 ('a-b1-2-15', 'Motorcycle + Threewheel', '[{"code":"A","lessons":2},{"code":"B1","lessons":15}]', 20400, 4750, 2000),
 ('a-b1-15-2', 'Motorcycle + Threewheel', '[{"code":"A","lessons":15},{"code":"B1","lessons":2}]', 20400, 4750, 2000),
 ('a-b1-15-15', 'Motorcycle + Threewheel', '[{"code":"A","lessons":15},{"code":"B1","lessons":15}]', 23750, 4750, 2400),
 ('a-b-2-5', 'Motorcycle + Car/Van (Manual)', '[{"code":"A","lessons":2},{"code":"B","lessons":5}]', 17500, 4750, 1800),
 ('a-b-2-15', 'Motorcycle + Car/Van (Manual)', '[{"code":"A","lessons":2},{"code":"B","lessons":15}]', 25900, 4750, 2500),
 ('a-b-15-5', 'Motorcycle + Car/Van (Manual)', '[{"code":"A","lessons":15},{"code":"B","lessons":5}]', 24100, 4750, 2400),
 ('a-b-15-15', 'Motorcycle + Car/Van (Manual)', '[{"code":"A","lessons":15},{"code":"B","lessons":15}]', 28800, 4750, 3000),
 ('a-b-auto-2-15', 'Motorcycle + Car (Auto)', '[{"code":"A","lessons":2},{"code":"B (Auto)","lessons":15}]', 28900, 4750, 3000),
 ('a-b-auto-15-15', 'Motorcycle + Car (Auto)', '[{"code":"A","lessons":15},{"code":"B (Auto)","lessons":15}]', 31800, 4750, 3200),
 ('b1-b-2-5', 'Threewheel + Car/Van (Manual)', '[{"code":"B1","lessons":2},{"code":"B","lessons":5}]', 19300, 4250, 2000),
 ('b1-b-2-15', 'Threewheel + Car/Van (Manual)', '[{"code":"B1","lessons":2},{"code":"B","lessons":15}]', 25900, 4250, 2600),
 ('b1-b-15-5', 'Threewheel + Car/Van (Manual)', '[{"code":"B1","lessons":15},{"code":"B","lessons":5}]', 25300, 4250, 2600),
 ('b1-b-15-15', 'Threewheel + Car/Van (Manual)', '[{"code":"B1","lessons":15},{"code":"B","lessons":15}]', 31300, 4250, 3200),
 ('a-b1-b-2-2-5', 'Motorcycle + Threewheel + Car/Van (Manual)', '[{"code":"A","lessons":2},{"code":"B1","lessons":2},{"code":"B","lessons":5}]', 23300, 5250, 2400),
 ('a-b1-b-2-2-15', 'Motorcycle + Threewheel + Car/Van (Manual)', '[{"code":"A","lessons":2},{"code":"B1","lessons":2},{"code":"B","lessons":15}]', 32200, 5250, 3000),
 ('a-b1-b-2-15-5', 'Motorcycle + Threewheel + Car/Van (Manual)', '[{"code":"A","lessons":2},{"code":"B1","lessons":15},{"code":"B","lessons":5}]', 33400, 5250, 3000),
 ('a-b1-b-2-15-15', 'Motorcycle + Threewheel + Car/Van (Manual)', '[{"code":"A","lessons":2},{"code":"B1","lessons":15},{"code":"B","lessons":15}]', 35900, 5250, 3600),
 ('a-b1-b-15-2-5', 'Motorcycle + Threewheel + Car/Van (Manual)', '[{"code":"A","lessons":15},{"code":"B1","lessons":2},{"code":"B","lessons":5}]', 32900, 5250, 3400),
 ('a-b1-b-15-2-15', 'Motorcycle + Threewheel + Car/Van (Manual)', '[{"code":"A","lessons":15},{"code":"B1","lessons":2},{"code":"B","lessons":15}]', 35900, 5250, 3500),
 ('a-b1-b-15-15-15', 'Motorcycle + Threewheel + Car/Van (Manual)', '[{"code":"A","lessons":15},{"code":"B1","lessons":15},{"code":"B","lessons":15}]', 37700, 5250, 3800),
 ('d-5', 'Bus', '[{"code":"D","lessons":5}]', 16200, 3750, 0),
 ('d-15', 'Bus', '[{"code":"D","lessons":15}]', 25250, 3750, 0),
 ('ce-5', 'Primemover', '[{"code":"CE","lessons":5}]', 42700, 3750, 0),
 ('ce-15', 'Primemover', '[{"code":"CE","lessons":15}]', 49900, 3750, 0),
 ('d-ce-5-5', 'Bus + Primemover', '[{"code":"D","lessons":5},{"code":"CE","lessons":5}]', 49000, 4250, 0),
 ('d-ce-5-15', 'Bus + Primemover', '[{"code":"D","lessons":5},{"code":"CE","lessons":15}]', 55500, 4250, 0),
 ('d-ce-15-15', 'Bus + Primemover', '[{"code":"D","lessons":15},{"code":"CE","lessons":15}]', 62000, 4250, 0)
 ON DUPLICATE KEY UPDATE id = pricing_training_packages.id;
