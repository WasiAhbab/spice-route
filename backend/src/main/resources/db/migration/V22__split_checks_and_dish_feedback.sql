CREATE TABLE check_splits (
    visit_id uuid PRIMARY KEY REFERENCES table_visits(id) ON DELETE CASCADE,
    mode text NOT NULL CHECK (mode IN ('EVEN', 'ITEMS')),
    guest_count integer NOT NULL CHECK (guest_count BETWEEN 2 AND 12)
);

CREATE TABLE check_split_guests (
    visit_id uuid NOT NULL REFERENCES check_splits(visit_id) ON DELETE CASCADE,
    seat integer NOT NULL CHECK (seat BETWEEN 1 AND 12),
    guest_key uuid NOT NULL,
    PRIMARY KEY (visit_id, seat),
    UNIQUE (visit_id, guest_key)
);

CREATE TABLE check_split_claims (
    visit_id uuid NOT NULL,
    seat integer NOT NULL,
    item_id uuid NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
    quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
    PRIMARY KEY (visit_id, seat, item_id),
    FOREIGN KEY (visit_id, seat) REFERENCES check_split_guests(visit_id, seat) ON DELETE CASCADE
);

CREATE TABLE check_split_settlements (
    visit_id uuid NOT NULL REFERENCES check_splits(visit_id) ON DELETE CASCADE,
    seat integer NOT NULL CHECK (seat BETWEEN 1 AND 12),
    amount numeric(16,2) NOT NULL CHECK (amount > 0),
    recorded_by uuid NOT NULL REFERENCES users(id),
    recorded_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (visit_id, seat)
);

ALTER TABLE feedback
    ADD COLUMN dish_order_item_id uuid REFERENCES order_items(id) ON DELETE SET NULL,
    ADD COLUMN dish_rating integer CHECK (dish_rating BETWEEN 1 AND 5),
    ADD COLUMN dish_comment text CHECK (length(dish_comment) <= 500);

CREATE INDEX table_visits_latest_closed ON table_visits(table_id, closed_at DESC) WHERE closed_at IS NOT NULL;
CREATE INDEX feedback_dish_item ON feedback(dish_order_item_id) WHERE dish_order_item_id IS NOT NULL;
CREATE INDEX restaurant_orders_branch_replay ON restaurant_orders(branch_id, created_at, id);
