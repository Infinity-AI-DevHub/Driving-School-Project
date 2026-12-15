ALTER TABLE staff_accounts ADD COLUMN interface_language ENUM('en', 'si', 'ta') NOT NULL DEFAULT 'en';
ALTER TABLE student_accounts ADD COLUMN interface_language ENUM('en', 'si', 'ta') NOT NULL DEFAULT 'en';
