package com.spiceroute.analytics;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiSummaryRepository extends JpaRepository<AiSummary, UUID> {
    java.util.List<AiSummary> findTop50ByBranchIdOrderByCreatedAtDesc(UUID branchId);
    Optional<AiSummary> findFirstByBranchIdAndDateFromAndDateToOrderByCreatedAtDesc(
        UUID branchId, java.time.LocalDate dateFrom, java.time.LocalDate dateTo);
    Optional<AiSummary> findByBranchIdAndInputHash(UUID branchId, String inputHash);
}
