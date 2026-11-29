package com.spiceroute.management;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import org.hibernate.annotations.Subselect;
import java.util.UUID;
import org.hibernate.annotations.Immutable;

/** Read-only entitlement view; never persisted by Hibernate. */
@Entity
@Immutable
@Subselect("SELECT id FROM usable_branches")
public class UsableBranch {
    @Id
    private UUID id;

    protected UsableBranch() {}
}
