-- Printed menu links can submit orders for the current seating only.
-- This key never authorizes reading or changing the shared check.
ALTER TABLE table_visits ADD COLUMN order_key uuid NOT NULL DEFAULT gen_random_uuid();
