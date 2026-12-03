import { download } from "@/lib/api";
import { useState } from "react";
import {
  Check,
  CalendarClock,
  DatabaseBackup,
  Download,
  Gauge,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import { plans } from "../plan-catalog";
import { formatSubscriptionDate, type Subscription } from "../types";
import { WorkspaceCapacity } from "./workspace-capacity";

type Props = {
  subscription?: Subscription;
  error: string;
  onRefresh: () => void;
  loading: boolean;
};

export function SubscriptionSummary({ subscription, error, onRefresh, loading }: Props) {
  const [backupError, setBackupError] = useState("");
  const [exporting, setExporting] = useState(false);
  async function backup() {
    setExporting(true);
    setBackupError("");
    try {
      await download("/manage/subscription/backup", "", "spice-route-backup.json");
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : "Backup failed");
    } finally {
      setExporting(false);
    }
  }
  const plan = plans.find((entry) => entry.id === subscription?.plan);
  const locked =
    subscription &&
    subscription.lockedRestaurants + subscription.lockedBranches + subscription.lockedTables > 0;

  return (
    <section
      className="panel subscription-summary"
      aria-labelledby="current-subscription-title"
      data-motion="enter"
    >
      <div className="subscription-summary-bar">
        <h2 id="current-subscription-title">Current subscription</h2>
        <button type="button" className="secondary" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" /> {loading ? "Refreshing…" : "Refresh status"}
        </button>
      </div>

      {subscription && plan ? (
        <>
          <div className="subscription-summary-layout">
            <div className="subscription-plan-identification">
              <div className="subscription-summary-heading">
                <span className="tag subscription-active">
                  <Check size={13} aria-hidden="true" />
                  {subscription.lifecycle === "GRACE" ? "Grace access" : "Active plan"}
                </span>
                <strong className="plan-price">{plan.name}</strong>
              </div>
              {subscription.expiresAt ? (
                <div className="subscription-renewal" role="status">
                  {subscription.renewalAvailable ? (
                    <CalendarClock size={21} aria-hidden="true" />
                  ) : (
                    <LockKeyhole size={21} aria-hidden="true" />
                  )}
                  <div>
                    <strong>
                      {subscription.lifecycle === "GRACE"
                        ? "Grace period for overdue payment"
                        : subscription.renewalAvailable
                          ? "Renewal is available"
                          : "Renewal window"}
                    </strong>
                    <p>
                      Expires {formatSubscriptionDate(subscription.expiresAt)} (Dhaka time) ·{" "}
                      {subscription.daysRemaining} day{subscription.daysRemaining === 1 ? "" : "s"}{" "}
                      remaining.
                    </p>
                    <small>
                      {subscription.lifecycle === "GRACE"
                        ? `Paid access ends ${formatSubscriptionDate(subscription.graceEndsAt)} (Dhaka time). Renew or export before then.`
                        : subscription.renewalAvailable
                          ? "Renew now to extend your existing expiry by one month."
                          : subscription.renewalOpensAt
                            ? `Renewal opens ${formatSubscriptionDate(subscription.renewalOpensAt)} (Dhaka time).`
                            : "Renewal opens during the final five days."}
                    </small>
                  </div>
                </div>
              ) : (
                <p>Free forever. No payment required.</p>
              )}
            </div>
            <div className="subscription-capacity">
              <h3>
                <Gauge size={19} aria-hidden="true" /> Workspace usage
              </h3>
              <WorkspaceCapacity subscription={subscription} />
            </div>
          </div>
          {(locked || subscription.lifecycle === "EXPIRED") && (
            <div className="lifecycle-warning" role="status">
              <strong>
                {subscription.lifecycle === "EXPIRED"
                  ? "Your paid access has ended."
                  : "Some locations are above your plan limits."}
              </strong>
              <p>
                Locked resources include {subscription.lockedRestaurants} restaurants,{" "}
                {subscription.lockedBranches} branches, and {subscription.lockedTables} tables.
                Choose the resources to prioritize below. Your saved data is available in the
                workspace backup.
              </p>
            </div>
          )}
          <div className="subscription-backup">
            <span className="billing-ledger-icon">
              <DatabaseBackup size={20} aria-hidden="true" />
            </span>
            <div>
              <strong>Private workspace backup</strong>
              <p className="muted">
                After the seven-day grace period, excess resources are locked. Your saved data stays
                available in the backup.
              </p>
            </div>
            <button
              type="button"
              className="secondary"
              onClick={() => void backup()}
              disabled={exporting}
            >
              <Download size={16} aria-hidden="true" />
              {exporting ? "Preparing backup…" : "Download workspace backup"}
            </button>
            {backupError && (
              <p className="subscription-backup-error" role="alert">
                {backupError}
              </p>
            )}
          </div>
          {error && (
            <p role="alert" className="muted">
              Could not refresh subscription. {error}
            </p>
          )}
        </>
      ) : (
        <p role={error ? "alert" : "status"}>{error || "Loading subscription…"}</p>
      )}
    </section>
  );
}
