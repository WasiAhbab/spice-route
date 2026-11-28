-- A verified late payment may require reconciliation if another checkout changed entitlement.
-- Preserve the payment record without granting a second subscription period automatically.
ALTER TABLE payment_transactions DROP CONSTRAINT payment_transactions_status_check;
ALTER TABLE payment_transactions ADD CONSTRAINT payment_transactions_status_check
    CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REVIEW_REQUIRED'));
