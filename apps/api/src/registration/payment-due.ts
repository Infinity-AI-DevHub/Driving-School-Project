// The outer learner registration is aliased as r in both callers.
export const hasOverdueInstalment = `EXISTS (
  SELECT 1 FROM learner_payment_plans plan
  JOIN JSON_TABLE(plan.schedule, '$[*]' COLUMNS(dueOn DATE PATH '$.dueOn', amount BIGINT PATH '$.amount')) item
  WHERE plan.registration_id=r.id
    AND plan.revision=(SELECT MAX(latest.revision) FROM learner_payment_plans latest WHERE latest.registration_id=r.id)
    AND item.dueOn<DATE(UTC_TIMESTAMP()+INTERVAL 330 MINUTE)
  GROUP BY plan.baseline_paid_cents
  HAVING SUM(item.amount)>GREATEST(0,COALESCE((SELECT SUM(payment.amount_cents)
    FROM learner_payments payment WHERE payment.registration_id=r.id),0)-plan.baseline_paid_cents)
)`;
