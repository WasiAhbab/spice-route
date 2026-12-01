ALTER TABLE payment_transactions
    ADD COLUMN channel text NOT NULL DEFAULT 'SSLCOMMERZ'
        CHECK (channel IN ('SSLCOMMERZ', 'LOCAL')),
    ADD COLUMN checkout_url text;
