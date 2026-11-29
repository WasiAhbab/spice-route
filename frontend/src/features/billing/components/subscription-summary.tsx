import { download } from "@/lib/api";
import { useState } from "react";
import { Check, CalendarClock, LockKeyhole } from "lucide-react";
import { plans } from "../plan-catalog";
import { formatSubscriptionDate, type Subscription } from "../types";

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

  return (
    <section className="panel subscription-summary">
      <div className="section-head">
        <h3>Current subscription</h3>
        <button type="button" className="secondary" onClick={onRefresh} disabled={loading}>
          Refresh status
        </button>
      </div>

      {subscription && plan ? (
        <>
          <div className="subscription-summary-heading">
            <strong className="plan-price">{plan.name}</strong>
            <span className="tag subscription-active">
              <Check size={13} />{" "}
              {subscription.lifecycle === "GRACE" ? "Grace access" : "Active plan"}
            </span>
          </div>
          {subscription.expiresAt ? (
            <div className="subscription-renewal" role="status">
              {subscription.renewalAvailable ? (
                <CalendarClock size={21} />
              ) : (
                <LockKeyhole size={21} />
              )}
              <div>
                <strong>
                  {subscription.lifecycle === "GRACE"
                    ? "Payment overdue — grace period"
                    : subscription.renewalAvailable
                      ? "Renewal is now available"
                      : "Your subscription is active"}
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
                      ? "Renew now to extend your existing expiry by one month. No remaining time is lost."
                      : subscription.renewalOpensAt
                        ? `Renewal opens ${formatSubscriptionDate(subscription.renewalOpensAt)} (Dhaka time).`
                        : "Renewal opens during the final five days."}
                </small>
              </div>
            </div>
          ) : (
            <p className="muted">Free forever · No payment required.</p>
          )}

          <div className="usage-grid">
            <div>
              <span>Restaurants</span>
              <strong>
                {subscription.restaurantsUsed} / {subscription.restaurantLimit}
              </strong>
              <progress
                aria-label="Restaurant usage"
                value={Math.min(subscription.restaurantsUsed, subscription.restaurantLimit)}
                max={subscription.restaurantLimit}
              />
            </div>
            <div>
              <span>AI reports</span>
              <strong>
                {subscription.aiUsed} / {subscription.aiLimit}
              </strong>
              <progress
                aria-label="AI report usage"
                value={Math.min(subscription.aiUsed, subscription.aiLimit)}
                max={subscription.aiLimit}
              />
              <small>Resets {subscription.resetDate} (Dhaka time)</small>
            </div>
          </div>
          {subscription.lifecycle === "EXPIRED" && (
            <div className="lifecycle-warning" role="status">
              <strong>Your paid access has ended.</strong>
              <p>
                Free access continues. Locked resources: {subscription.lockedRestaurants}{" "}
                restaurants, {subscription.lockedBranches} branches, {subscription.lockedTables}{" "}
                tables. Renew to restore access within your new plan limits. Nothing has been
                deleted.
              </p>
            </div>
          )}
          <small>
            After the seven-day grace period, excess resources are locked, not deleted. Saved data
            remains available in your private backup.
          </small>
          <button
            type="button"
            className="secondary"
            onClick={() => void backup()}
            disabled={exporting}
          >
            {exporting ? "Preparing backup…" : "Download workspace backup"}
          </button>
          {backupError && <p role="alert">{backupError}</p>}
          {error && (
            <p role="alert" className="muted">
              Could not refresh: {error}
            </p>
          )}
        </>
      ) : (
        <p role="status">{error || "Loading subscription…"}</p>
      )}
    </section>
  );
}
