ALTER TABLE staff_accounts
  ADD COLUMN instructor_title ENUM('assistant','instructor','senior'),
  ADD CONSTRAINT staff_instructor_title_role CHECK (role = 'instructor' OR instructor_title IS NULL);
