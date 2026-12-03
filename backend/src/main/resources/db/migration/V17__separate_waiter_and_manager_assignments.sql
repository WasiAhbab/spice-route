ALTER TABLE users ADD CONSTRAINT uq_user_id_role UNIQUE (id, role);

ALTER TABLE branch_assignments ADD COLUMN assignment_role text;
UPDATE branch_assignments a SET assignment_role = u.role FROM users u WHERE u.id = a.user_id;
ALTER TABLE branch_assignments
    ALTER COLUMN assignment_role SET NOT NULL,
    ADD CONSTRAINT fk_branch_assignment_user_role
        FOREIGN KEY (user_id, assignment_role) REFERENCES users(id, role) ON UPDATE CASCADE,
    DROP CONSTRAINT uq_branch_single_manager;

-- Both staff provisioning paths can continue to assign a user by ID.
CREATE FUNCTION set_branch_assignment_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    SELECT role INTO NEW.assignment_role FROM users WHERE id = NEW.user_id;
    RETURN NEW;
END;
$$;

CREATE TRIGGER branch_assignment_role
    BEFORE INSERT OR UPDATE OF user_id ON branch_assignments
    FOR EACH ROW EXECUTE FUNCTION set_branch_assignment_role();

CREATE UNIQUE INDEX uq_branch_single_manager ON branch_assignments(branch_id)
    WHERE assignment_role = 'MANAGER';
