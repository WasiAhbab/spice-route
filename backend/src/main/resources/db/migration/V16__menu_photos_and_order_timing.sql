CREATE TABLE menu_item_photos (
    item_id uuid PRIMARY KEY REFERENCES menu_items(id) ON DELETE CASCADE,
    version uuid NOT NULL UNIQUE,
    jpeg bytea NOT NULL CHECK (octet_length(jpeg) BETWEEN 1 AND 524288)
);

ALTER TABLE menu_items ADD COLUMN prep_minutes smallint NOT NULL DEFAULT 15
    CHECK (prep_minutes BETWEEN 1 AND 180);
ALTER TABLE order_items ADD COLUMN prep_minutes smallint NOT NULL DEFAULT 15
    CHECK (prep_minutes BETWEEN 1 AND 180);

ALTER TABLE restaurant_orders
    ADD COLUMN preparing_at timestamptz,
    ADD COLUMN ready_at timestamptz,
    ADD COLUMN served_at timestamptz,
    ADD COLUMN service_estimate_at timestamptz;

-- Existing receipts use recorded kitchen transitions when they are available.
WITH timing AS (
    SELECT order_id,
           min(created_at) FILTER (WHERE to_status = 'PREPARING') AS preparing_at,
           min(created_at) FILTER (WHERE to_status = 'READY') AS ready_at,
           min(created_at) FILTER (WHERE to_status = 'SERVED') AS served_at
    FROM order_audit_events
    WHERE event_type = 'STATUS' AND to_status IN ('PREPARING', 'READY', 'SERVED')
    GROUP BY order_id
)
UPDATE restaurant_orders o
SET preparing_at = timing.preparing_at, ready_at = timing.ready_at, served_at = timing.served_at
FROM timing
WHERE o.id = timing.order_id;

CREATE INDEX order_service_timing_recent ON restaurant_orders(branch_id, served_at DESC)
    WHERE status = 'SERVED' AND served_at IS NOT NULL AND ready_at IS NOT NULL;
