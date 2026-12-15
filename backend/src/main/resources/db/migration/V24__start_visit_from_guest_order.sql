-- An available table can offer a key before its first order starts a visit.
ALTER TABLE restaurant_tables ADD COLUMN next_order_key uuid NOT NULL DEFAULT gen_random_uuid();

-- Guest visits have no staff opener.
ALTER TABLE table_visits ALTER COLUMN opened_by DROP NOT NULL;
