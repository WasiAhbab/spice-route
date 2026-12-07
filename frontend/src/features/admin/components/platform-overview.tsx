import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  CircleCheck,
  CreditCard,
  Database,
  Grid2X2,
  Layers3,
  Mail,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  UsersRound,
} from "lucide-react";
import { AdminBadge, adminLabel, adminMoney, adminNumber } from "./admin-display";
import { adminHref } from "./admin-navigation";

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

const counters = [
  { label: "Owner accounts", key: "owners", Icon: UsersRound, to: "owners" },
  { label: "Restaurants", key: "restaurants", Icon: Store, to: "restaurants" },
  { label: "Branches", key: "branches", Icon: MapPin, to: "restaurants" },
  { label: "Tables", key: "tables", Icon: Grid2X2, to: "restaurants" },
] as const;

const attention = [
  {
    label: "Payments to reconcile",
    key: "reconciliation",
    Icon: CreditCard,
    to: "payments",
    filter: "REVIEW_REQUIRED",
  },
  {
    label: "Subscriptions in grace",
    key: "grace",
    Icon: CalendarClock,
    to: "subscriptions",
    filter: "GRACE",
  },
  {
    label: "Renewal notice failures",
    key: "notice_failures",
    Icon: BellRing,
    to: "notices",
    filter: "PENDING",
  },
] as const;

const services = [
  { label: "PostgreSQL database", key: "database", Icon: Database },
  { label: "Payment gateway", key: "sandboxConfigured", Icon: CreditCard },
  { label: "Gemini AI", key: "aiConfigured", Icon: Sparkles },
  { label: "Renewal email", key: "emailConfigured", Icon: Mail },
] as const;

export function PlatformOverviewPanel({
  overview,
  error,
  refresh,
  refreshing,
  updated,
}: {
  overview?: PlatformOverview;
  error: string;
  refresh: () => void;
  refreshing: boolean;
  updated?: string;
}) {
  const metrics = overview?.metrics;
  const paid = metrics?.paid_active ?? 0;
  const planTotal = overview?.plans.reduce((sum, entry) => sum + Number(entry.total), 0) ?? 0;
  return (
    <div className="admin-overview">
      <div className="admin-overview-toolbar">
        <div>
          <h2>Platform footprint</h2>
          {updated && (
            <p>
              Updated{" "}
              <time dateTime={updated}>
                {new Date(updated).toLocaleTimeString("en-BD", {
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: "Asia/Dhaka",
                })}{" "}
                Dhaka time
              </time>
            </p>
          )}
        </div>
        <button type="button" className="admin-control" onClick={refresh} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? "spin" : undefined} aria-hidden="true" />
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {error && (
        <p role="alert" className="admin-inline-error">
          {error}
        </p>
      )}
      {!overview || !metrics ? (
        !error && (
          <div className="admin-metrics" role="status" aria-label="Loading platform metrics">
            {counters.map(({ key }) => (
              <span className="admin-skeleton" key={key} />
            ))}
          </div>
        )
      ) : (
        <>
          <div className="admin-metrics">
            {counters.map(({ label, key, Icon, to }) => (
              <a className="admin-metric" href={adminHref(to)} key={key}>
                <div>
                  <span className="admin-metric-icon">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </div>
                <strong>{adminNumber(Number(metrics[key] ?? 0))}</strong>
                <span>{label}</span>
              </a>
            ))}
          </div>
          <div className="admin-overview-grid">
            <section
              className="admin-panel admin-attention"
              aria-labelledby="admin-attention-title"
            >
              <header className="admin-panel-heading">
                <div>
                  <h2 id="admin-attention-title">Needs attention</h2>
                  <p>Billing and renewal follow-up.</p>
                </div>
                <span className="admin-metric-icon">
                  <BellRing size={19} aria-hidden="true" />
                </span>
              </header>
              <ul className="admin-data-list">
                {attention.map(({ key, label, to, filter, Icon }) => (
                  <li key={key}>
                    <a href={adminHref(to, filter)}>
                      <Icon size={18} aria-hidden="true" />
                      <span>{label}</span>
                      <AdminBadge tone={metrics[key] > 0 ? "amber" : "neutral"}>
                        {adminNumber(Number(metrics[key] ?? 0))}
                      </AdminBadge>
                      <ArrowRight size={16} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
            <section className="admin-panel" aria-labelledby="admin-plans-title">
              <header className="admin-panel-heading">
                <div>
                  <h2 id="admin-plans-title">Plan distribution</h2>
                  <p>
                    {adminNumber(paid)} active paid {paid === 1 ? "subscription" : "subscriptions"}
                  </p>
                </div>
                <span className="admin-metric-icon">
                  <Layers3 size={19} aria-hidden="true" />
                </span>
              </header>
              {overview.plans.length ? (
                <ul className="admin-plan-list">
                  {overview.plans.map(({ plan, total }) => {
                    const percent =
                      planTotal > 0 ? Math.round((Number(total) / planTotal) * 100) : 0;
                    return (
                      <li key={plan} data-plan={plan}>
                        <span>{adminLabel(plan)}</span>
                        <strong>{adminNumber(Number(total))}</strong>
                        <meter
                          min={0}
                          max={100}
                          value={percent}
                          aria-label={`${adminLabel(plan)} share of workspaces`}
                        />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="admin-panel-empty">No subscriptions to display.</p>
              )}
              <a className="admin-panel-link" href={adminHref("subscriptions")}>
                View subscriptions <ArrowRight size={15} aria-hidden="true" />
              </a>
            </section>
            <section className="admin-panel" aria-labelledby="admin-services-title">
              <header className="admin-panel-heading">
                <div>
                  <h2 id="admin-services-title">Connected services</h2>
                  <p>Provider configuration</p>
                </div>
                <span className="admin-metric-icon">
                  <ShieldCheck size={19} aria-hidden="true" />
                </span>
              </header>
              <ul className="admin-data-list admin-services">
                {services.map(({ key, label, Icon }) => (
                  <li key={key}>
                    <Icon size={17} aria-hidden="true" />
                    <span>{label}</span>
                    <AdminBadge tone={overview.integrations[key] ? "green" : "neutral"}>
                      {overview.integrations[key] && <CircleCheck size={13} aria-hidden="true" />}
                      {overview.integrations[key] ? "Configured" : "Not configured"}
                    </AdminBadge>
                  </li>
                ))}
              </ul>
            </section>
            <section className="admin-panel" aria-labelledby="admin-usage-title">
              <header className="admin-panel-heading">
                <div>
                  <h2 id="admin-usage-title">Platform usage</h2>
                  <p>Reporting activity and test payments.</p>
                </div>
                <span className="admin-metric-icon">
                  <Sparkles size={19} aria-hidden="true" />
                </span>
              </header>
              <dl className="admin-usage">
                <div>
                  <dt>AI reports this month</dt>
                  <dd>{adminNumber(Number(metrics.ai_this_month ?? 0))}</dd>
                </div>
                <div>
                  <dt>Sandbox collections</dt>
                  <dd>{adminMoney(Number(metrics.sandbox_collections ?? 0))}</dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
