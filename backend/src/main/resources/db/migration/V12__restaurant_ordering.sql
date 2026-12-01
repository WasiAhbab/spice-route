ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('OWNER','MANAGER','WAITER','ADMIN'));

CREATE TABLE menu_items (
  id uuid PRIMARY KEY,
  restaurant_id uuid NOT NULL REFERENCES restaurants(id),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  category text NOT NULL DEFAULT 'Other' CHECK (length(category) <= 80),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 500),
  base_price numeric(12,2) NOT NULL CHECK (base_price >= 0),
  dietary_tags text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id, restaurant_id)
);
CREATE INDEX menu_items_restaurant_active ON menu_items(restaurant_id, active, category, name);

CREATE TABLE branch_menu (
  branch_id uuid NOT NULL,
  restaurant_id uuid NOT NULL,
  item_id uuid NOT NULL,
  available boolean NOT NULL DEFAULT true,
  price_override numeric(12,2) CHECK (price_override >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(branch_id, item_id),
  FOREIGN KEY(branch_id, restaurant_id) REFERENCES branches(id, restaurant_id) ON DELETE CASCADE,
  FOREIGN KEY(item_id, restaurant_id) REFERENCES menu_items(id, restaurant_id) ON DELETE CASCADE
);

ALTER TABLE restaurant_tables ADD CONSTRAINT restaurant_tables_id_branch_unique UNIQUE (id, branch_id);

CREATE TABLE restaurant_orders (
  id uuid PRIMARY KEY,
  restaurant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  table_id uuid,
  order_token text NOT NULL,
  public_token uuid NOT NULL UNIQUE,
  source text NOT NULL CHECK (source IN ('QR','WAITER')),
  status text NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','ACCEPTED','PREPARING','READY','SERVED','CANCELLED')),
  waiter_id uuid REFERENCES users(id),
  idempotency_key text NOT NULL,
  customer_note text NOT NULL DEFAULT '' CHECK (length(customer_note) <= 500),
  subtotal numeric(12,2) NOT NULL CHECK (subtotal >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(branch_id, order_token),
  UNIQUE(branch_id, idempotency_key),
  UNIQUE(id, restaurant_id),
  UNIQUE(id, table_id),
  FOREIGN KEY(waiter_id, branch_id) REFERENCES branch_assignments(user_id, branch_id),
  FOREIGN KEY(branch_id, restaurant_id) REFERENCES branches(id, restaurant_id) ON DELETE CASCADE,
  FOREIGN KEY(table_id, branch_id) REFERENCES restaurant_tables(id, branch_id)
);
CREATE INDEX restaurant_orders_kitchen ON restaurant_orders(branch_id, status, created_at DESC);
CREATE INDEX restaurant_orders_history ON restaurant_orders(restaurant_id, created_at DESC);

CREATE TABLE order_items (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL,
  restaurant_id uuid NOT NULL,
  menu_item_id uuid,
  item_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price >= 0),
  dietary_tags text[] NOT NULL DEFAULT '{}',
  FOREIGN KEY(order_id, restaurant_id) REFERENCES restaurant_orders(id, restaurant_id) ON DELETE CASCADE,
  FOREIGN KEY(menu_item_id, restaurant_id) REFERENCES menu_items(id, restaurant_id)
);
CREATE INDEX order_items_order ON order_items(order_id);

CREATE TABLE recommended_pairings (
  id uuid PRIMARY KEY,
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  item_id uuid NOT NULL,
  companion_item_id uuid NOT NULL,
  label text NOT NULL DEFAULT 'Pairs well',
  active boolean NOT NULL DEFAULT true,
  CHECK(item_id <> companion_item_id),
  FOREIGN KEY(item_id, restaurant_id) REFERENCES menu_items(id, restaurant_id) ON DELETE CASCADE,
  FOREIGN KEY(companion_item_id, restaurant_id) REFERENCES menu_items(id, restaurant_id) ON DELETE CASCADE,
  UNIQUE(restaurant_id, item_id, companion_item_id)
);
CREATE TABLE recommendation_events (
  id uuid PRIMARY KEY,
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  item_id uuid NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  companion_item_id uuid NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  accepted boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(branch_id, restaurant_id) REFERENCES branches(id, restaurant_id) ON DELETE CASCADE,
  FOREIGN KEY(item_id, restaurant_id) REFERENCES menu_items(id, restaurant_id) ON DELETE CASCADE,
  FOREIGN KEY(companion_item_id, restaurant_id) REFERENCES menu_items(id, restaurant_id) ON DELETE CASCADE
);

CREATE TABLE order_audit_events (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES restaurant_orders(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id),
  event_type text NOT NULL CHECK (length(event_type) <= 40),
  from_status text,
  to_status text,
  details text NOT NULL DEFAULT '' CHECK (length(details) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_audit_timeline ON order_audit_events(order_id, created_at);

ALTER TABLE feedback ALTER COLUMN table_id DROP NOT NULL;
ALTER TABLE feedback ADD COLUMN order_id uuid REFERENCES restaurant_orders(id) ON DELETE SET NULL;
ALTER TABLE feedback ADD COLUMN food_rating integer CHECK(food_rating BETWEEN 1 AND 5);
ALTER TABLE feedback ADD COLUMN environment_rating integer CHECK(environment_rating BETWEEN 1 AND 5);
ALTER TABLE feedback ADD COLUMN staff_rating integer CHECK(staff_rating BETWEEN 1 AND 5);
ALTER TABLE feedback ADD COLUMN overall_rating integer CHECK(overall_rating BETWEEN 1 AND 5);
ALTER TABLE feedback ADD COLUMN waiter_user_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE feedback ADD COLUMN waiter_rating integer CHECK(waiter_rating BETWEEN 1 AND 5);
CREATE UNIQUE INDEX feedback_one_per_order ON feedback(order_id) WHERE order_id IS NOT NULL;
