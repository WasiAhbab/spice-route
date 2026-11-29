-- Keep archived/over-quota resources intact. Eligibility is evaluated at request time,
-- so it cannot depend on a maintenance job running at the exact expiry instant.
ALTER TABLE restaurants ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE branches ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE restaurant_tables ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE restaurants ADD COLUMN retention_priority_at timestamptz;
ALTER TABLE branches ADD COLUMN retention_priority_at timestamptz;
ALTER TABLE restaurant_tables ADD COLUMN retention_priority_at timestamptz;

CREATE VIEW workspace_entitlements AS
SELECT u.id AS owner_id,
    CASE WHEN s.plan <> 'FREE' AND s.expires_at + interval '168 hours' > now()
         THEN s.plan ELSE 'FREE' END AS plan,
    CASE WHEN s.plan <> 'FREE' AND s.expires_at > now() THEN 'ACTIVE'
         WHEN s.plan <> 'FREE' AND s.expires_at + interval '168 hours' > now() THEN 'GRACE'
         WHEN s.plan <> 'FREE' THEN 'EXPIRED' ELSE 'FREE' END AS lifecycle
FROM users u LEFT JOIN subscriptions s ON s.owner_id = u.id
WHERE u.role = 'OWNER';

CREATE VIEW usable_restaurants AS
SELECT id, owner_id FROM (
    SELECT r.id, r.owner_id, e.plan, r.active,
           row_number() OVER (PARTITION BY r.owner_id ORDER BY r.retention_priority_at DESC NULLS LAST, r.created_at, r.id) AS position
    FROM restaurants r JOIN workspace_entitlements e ON e.owner_id = r.owner_id
    JOIN users u ON u.id = r.owner_id
    WHERE NOT r.archived AND u.active AND NOT u.owner_suspended
) ranked WHERE active AND position <= CASE plan WHEN 'ENTERPRISE' THEN 20 WHEN 'PRO' THEN 5 ELSE 2 END;

CREATE VIEW usable_branches AS
SELECT id FROM (
    SELECT b.id, e.plan,
           row_number() OVER (PARTITION BY b.restaurant_id ORDER BY b.retention_priority_at DESC NULLS LAST, b.created_at, b.id) AS position
    FROM branches b JOIN usable_restaurants r ON r.id = b.restaurant_id
    JOIN workspace_entitlements e ON e.owner_id = r.owner_id WHERE NOT b.archived
) ranked WHERE position <= CASE plan WHEN 'ENTERPRISE' THEN 25 WHEN 'PRO' THEN 10 ELSE 2 END;

CREATE VIEW usable_tables AS
SELECT id FROM (
    SELECT t.id, e.plan,
           row_number() OVER (PARTITION BY t.branch_id ORDER BY t.retention_priority_at DESC NULLS LAST, t.created_at, t.id) AS position
    FROM restaurant_tables t JOIN usable_branches b ON b.id = t.branch_id
    JOIN branches source ON source.id = b.id JOIN restaurants r ON r.id = source.restaurant_id
    JOIN workspace_entitlements e ON e.owner_id = r.owner_id
) ranked WHERE position <= CASE plan WHEN 'ENTERPRISE' THEN 200 WHEN 'PRO' THEN 50 ELSE 15 END;

CREATE TABLE renewal_notices (
    owner_id uuid NOT NULL REFERENCES users(id),
    expires_at timestamptz NOT NULL,
    milestone integer NOT NULL CHECK (milestone IN (-3, 1, 3, 7)),
    status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENT','SUPERSEDED')),
    attempts integer NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    sent_at timestamptz,
    PRIMARY KEY (owner_id, expires_at, milestone)
);
CREATE TABLE platform_audit (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id uuid NOT NULL REFERENCES users(id),
    action text NOT NULL,
    target_type text NOT NULL,
    target_id text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX renewal_notices_due ON renewal_notices(next_attempt_at) WHERE status='PENDING';
