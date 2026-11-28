-- Do not choose a manager silently when historical assignments conflict.
DO $$
BEGIN
  IF EXISTS (SELECT branch_id FROM branch_assignments GROUP BY branch_id HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Resolve duplicate branch manager assignments before applying V8';
  END IF;
END $$;
ALTER TABLE branch_assignments ADD CONSTRAINT uq_branch_single_manager UNIQUE (branch_id);
