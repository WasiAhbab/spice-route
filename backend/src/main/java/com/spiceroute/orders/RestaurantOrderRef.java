package com.spiceroute.orders;

import com.spiceroute.management.Branch;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.util.UUID;

/** Minimal read mapping used to scope order-linked feedback to its branch. */
@Entity
@Table(name = "restaurant_orders")
public class RestaurantOrderRef {
    @Id private UUID id;

    @Column(name = "branch_id", insertable = false, updatable = false)
    private UUID branchId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "branch_id", insertable = false, updatable = false)
    private Branch branch;

    protected RestaurantOrderRef() {}

    public UUID getId() {
        return id;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public Branch getBranch() {
        return branch;
    }
}
