export type PlatformOverview = {
  metrics: Record<string, number>;
  plans: { plan: string; total: number }[];
  integrations: {
    database: boolean;
    sandboxConfigured: boolean;
    aiConfigured: boolean;
    emailConfigured: boolean;
  };
};

export function PlatformOverviewPanel({
  overview,
  error,
  refresh,
}: {
  overview?: PlatformOverview;
  error: string;
  refresh: () => void;
}) {
  return (
    <>
      <div className="section-head">
        <h3>Platform activity</h3>
        <button className="secondary" onClick={refresh}>
          Refresh
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!overview ? (
        <div className="panel" role="status">
          Loading platform metrics…
        </div>
      ) : (
        <>
          <div className="metrics platform-metrics">
            {[
              ["Owner accounts", "owners"],
              ["Restaurants", "restaurants"],
              ["Branches", "branches"],
              ["Tables", "tables"],
              ["Paid subscriptions", "paid_active"],
              ["In grace period", "grace"],
              ["Payment review", "reconciliation"],
              ["AI reports this month", "ai_this_month"],
              ["Sandbox collections (BDT)", "sandbox_collections"],
              ["Notice failures", "notice_failures"],
            ].map(([label, key]) => (
              <section className="panel metric" key={key}>
                <span>{label}</span>
                <strong>{Number(overview.metrics[key] ?? 0).toLocaleString("en-BD")}</strong>
              </section>
            ))}
          </div>
          <div className="platform-panels">
            <section className="panel">
              <h3>Subscription distribution</h3>
              {overview.plans.length ? (
                overview.plans.map((plan) => (
                  <div key={plan.plan} className="platform-plan">
                    <div className="section-head">
                      <span>{plan.plan}</span>
                      <strong>{plan.total}</strong>
                    </div>
                    <progress
                      max={Math.max(1, overview.metrics.owners)}
                      value={plan.total}
                      aria-label={`${plan.plan} subscriptions`}
                    />
                  </div>
                ))
              ) : (
                <p>No subscriptions yet.</p>
              )}
            </section>
            <section className="panel">
              <h3>Integration configuration</h3>
              <p className="muted">Configuration status for connected services.</p>
              {Object.entries(overview.integrations).map(([key, value]) => (
                <div className="record" key={key}>
                  <span>
                    {(
                      {
                        database: "Database connection",
                        sandboxConfigured: "Sandbox gateway",
                        aiConfigured: "Gemini AI",
                        emailConfigured: "Renewal email",
                      } as Record<string, string>
                    )[key] ?? key}
                  </span>
                  <span className="tag">{value ? "Configured" : "Not configured"}</span>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
    </>
  );
}
