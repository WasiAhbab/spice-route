-- Keep existing locations and QR tokens. Rank table slots across each workspace.
CREATE OR REPLACE VIEW usable_branches AS
SELECT id FROM (
    SELECT b.id, e.plan,
           row_number() OVER (
               PARTITION BY b.restaurant_id
               ORDER BY b.retention_priority_at DESC NULLS LAST, b.created_at, b.id
           ) AS position
    FROM branches b
    JOIN usable_restaurants r ON r.id=b.restaurant_id
    JOIN workspace_entitlements e ON e.owner_id=r.owner_id
    WHERE NOT b.archived
) ranked WHERE position <= CASE plan WHEN 'ENTERPRISE' THEN 10 WHEN 'PRO' THEN 3 ELSE 1 END;

CREATE OR REPLACE VIEW usable_tables AS
SELECT id FROM (
    SELECT t.id, e.plan,
           row_number() OVER (
               PARTITION BY r.owner_id
               ORDER BY t.retention_priority_at DESC NULLS LAST, t.created_at, t.id
           ) AS position
    FROM restaurant_tables t
    JOIN usable_branches q ON q.id=t.branch_id
    JOIN branches b ON b.id=q.id
    JOIN restaurants r ON r.id=b.restaurant_id
    JOIN workspace_entitlements e ON e.owner_id=r.owner_id
) ranked WHERE position <= CASE plan WHEN 'ENTERPRISE' THEN 50 WHEN 'PRO' THEN 20 ELSE 5 END;
