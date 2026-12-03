ALTER TABLE restaurant_orders
    ADD COLUMN service_waiter_id uuid,
    ADD COLUMN served_waiter_id uuid REFERENCES users(id),
    ADD CONSTRAINT order_service_waiter_branch
        FOREIGN KEY (service_waiter_id, branch_id) REFERENCES branch_assignments(user_id, branch_id);

-- The original waiter and placement actor continue to identify who entered the order.
UPDATE restaurant_orders SET service_waiter_id = waiter_id WHERE waiter_id IS NOT NULL;

-- Credit historical waiter deliveries where the status audit identifies a waiter.
-- Previously submitted reviews keep the waiter the guest originally rated.
UPDATE restaurant_orders o
SET served_waiter_id = (
    SELECT e.actor_id
    FROM order_audit_events e JOIN users u ON u.id = e.actor_id AND u.role = 'WAITER'
    WHERE e.order_id = o.id AND e.event_type = 'STATUS' AND e.to_status = 'SERVED'
    ORDER BY e.created_at DESC, e.id DESC LIMIT 1
)
WHERE o.status = 'SERVED';

CREATE INDEX restaurant_orders_waiter_deliveries
    ON restaurant_orders(branch_id, served_at, served_waiter_id)
    WHERE status = 'SERVED' AND served_waiter_id IS NOT NULL;
