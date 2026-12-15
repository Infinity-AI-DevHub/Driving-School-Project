ALTER TABLE learner_payments
  ADD COLUMN cash_received_cents INT UNSIGNED NULL,
  ADD CONSTRAINT learner_payment_cash_tender
    CHECK (cash_received_cents IS NULL OR (method = 'Cash' AND cash_received_cents >= amount_cents));
