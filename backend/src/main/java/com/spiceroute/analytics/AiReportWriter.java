package com.spiceroute.analytics;

import com.spiceroute.subscription.EntitlementService;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AiReportWriter {
    private final AiSummaryRepository summaries;
    private final EntitlementService limits;
    public AiReportWriter(AiSummaryRepository summaries, EntitlementService limits) {
        this.summaries=summaries; this.limits=limits;
    }
    @Transactional
    public void save(AiSummary summary, UUID reservation) {
        summaries.saveAndFlush(summary);
        limits.complete(reservation);
    }
}
