ALTER TABLE student_accounts ADD COLUMN digital_id CHAR(48) CHARACTER SET ascii COLLATE ascii_bin UNIQUE;
ALTER TABLE staff_accounts ADD COLUMN digital_id CHAR(48) CHARACTER SET ascii COLLATE ascii_bin UNIQUE;
