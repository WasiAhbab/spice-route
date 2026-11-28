package com.spiceroute.analytics;

import jakarta.persistence.*;
import java.util.UUID;
import java.time.Instant;

@Entity
@Table(name = "ai_summaries")
public class AiSummary {
    @Id
    private UUID id;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Column(name = "input_hash", nullable = false)
    private String inputHash;

    @Column(nullable = false)
    private String result;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "date_from")
    private java.time.LocalDate dateFrom;

    @Column(name = "date_to")
    private java.time.LocalDate dateTo;

    protected AiSummary() {}

    public void setRange(java.time.LocalDate from, java.time.LocalDate to) {
        dateFrom = from;
        dateTo = to;
    }

    public UUID getId() { return id; }
    public Instant getCreatedAt() { return createdAt; }
    public java.time.LocalDate getDateFrom() { return dateFrom; }
    public java.time.LocalDate getDateTo() { return dateTo; }

    public AiSummary(UUID id, UUID branchId, String inputHash, String result, Instant createdAt) {
        this.id = id;
        this.branchId = branchId;
        this.inputHash = inputHash;
        this.result = result;
        this.createdAt = createdAt;
    }

    public String getResult() { return result; }
}
