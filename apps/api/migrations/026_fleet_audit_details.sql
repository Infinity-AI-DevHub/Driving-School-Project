ALTER TABLE staff_audit ADD COLUMN details JSON NULL;
CREATE INDEX staff_audit_action_id ON staff_audit (action,id);
