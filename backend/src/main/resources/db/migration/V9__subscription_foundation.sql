CREATE TABLE subscriptions (
    owner_id uuid PRIMARY KEY REFERENCES users(id),
    plan text NOT NULL CHECK(plan IN ('FREE','PRO','ENTERPRISE')),
    expires_at timestamptz,
    CHECK ((plan='FREE' AND expires_at IS NULL) OR (plan<>'FREE' AND expires_at IS NOT NULL))
);
CREATE TABLE ai_usage_reservations (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users(id),
    month_start date NOT NULL,
    reserved_at timestamptz NOT NULL DEFAULT now(),
    completed boolean NOT NULL DEFAULT false
);
CREATE INDEX ai_usage_owner_month ON ai_usage_reservations(owner_id,month_start);
CREATE TABLE payment_transactions (
    id varchar(30) PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users(id),
    plan text NOT NULL CHECK (plan IN ('PRO','ENTERPRISE')),
    amount numeric(10,2) NOT NULL CHECK (amount>0),
    status text NOT NULL CHECK (status IN ('PENDING','PAID','FAILED','CANCELLED')),
    validation_id text UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    paid_at timestamptz
);
CREATE INDEX payment_owner_date ON payment_transactions(owner_id,created_at DESC);
