CREATE TABLE table_visits (
    id uuid PRIMARY KEY,
    table_id uuid NOT NULL,
    branch_id uuid NOT NULL,
    code text NOT NULL CHECK (code ~ '^[0-9]{6}$'),
    opened_at timestamptz NOT NULL DEFAULT now(),
    opened_by uuid NOT NULL REFERENCES users(id),
    closed_at timestamptz,
    closed_by uuid REFERENCES users(id),
    bill_requested_at timestamptz,
    service_requested_at timestamptz,
    FOREIGN KEY (table_id,branch_id) REFERENCES restaurant_tables(id,branch_id),
    UNIQUE (table_id,code),
    UNIQUE (id,table_id,branch_id)
);
CREATE UNIQUE INDEX table_visits_one_open ON table_visits(table_id) WHERE closed_at IS NULL;
CREATE INDEX table_visits_branch_history ON table_visits(branch_id,opened_at DESC,id);

ALTER TABLE restaurant_orders ADD COLUMN visit_id uuid;
ALTER TABLE restaurant_orders ADD COLUMN placed_by uuid REFERENCES users(id);
ALTER TABLE restaurant_orders ADD COLUMN request_hash text;
ALTER TABLE restaurant_orders ADD CONSTRAINT restaurant_orders_visit_scope
    FOREIGN KEY (visit_id,table_id,branch_id) REFERENCES table_visits(id,table_id,branch_id);
ALTER TABLE restaurant_orders ADD CONSTRAINT restaurant_orders_visit_requires_table
    CHECK (visit_id IS NULL OR table_id IS NOT NULL);
CREATE INDEX restaurant_orders_visit ON restaurant_orders(visit_id) WHERE visit_id IS NOT NULL;

ALTER TABLE branches ADD COLUMN qr_orders_paused boolean NOT NULL DEFAULT false;
ALTER TABLE branches ADD COLUMN qr_pause_message text NOT NULL DEFAULT '' CHECK (length(qr_pause_message)<=160);

ALTER TABLE menu_items
    ADD COLUMN modifier_groups jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(modifier_groups)='array'),
    ADD COLUMN allergen_note text NOT NULL DEFAULT '' CHECK (length(allergen_note)<=400);
ALTER TABLE order_items
    ADD COLUMN modifiers jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(modifiers)='array'),
    ADD COLUMN line_note text NOT NULL DEFAULT '' CHECK (length(line_note)<=180),
    ADD COLUMN voided_at timestamptz,
    ADD COLUMN voided_by uuid REFERENCES users(id);
