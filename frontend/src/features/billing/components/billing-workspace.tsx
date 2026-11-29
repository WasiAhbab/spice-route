"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { RetentionPanel } from "./retention-panel";
import { PaymentResult } from "./payment-result";
import { PlanCards } from "./plan-cards";
import { CheckoutConfirmation } from "./checkout-confirmation";
import { SubscriptionSummary } from "./subscription-summary";
import { formatPrice, type PlanName } from "../plan-catalog";
import type { Billing, Subscription } from "../types";

type Props = { initialPlan?: PlanName; transaction?: string };

export function BillingWorkspace({ initialPlan, transaction }: Props) {
  const router = useRouter();
  const { session } = useWorkspace();
  const owner = session?.role === "OWNER";
  const current = useWorkspaceQuery<Subscription>(owner ? "/manage/subscription" : null);
  const billing = useWorkspaceQuery<Billing>(owner ? "/billing" : null);
  const [manualPlan, setManualPlan] = useState<PlanName>();
  const [dismissedPlan, setDismissedPlan] = useState<PlanName>();
  const [openedPlan, setOpenedPlan] = useState<PlanName>();

  const subscription = current.data;
  const selected = manualPlan ?? (initialPlan !== dismissedPlan ? initialPlan : undefined);
  const ready = Boolean(
    subscription &&
    !current.loading &&
    !current.error &&
    !billing.loading &&
    !billing.error &&
    billing.data,
  );
  const refresh = useRef(() => {});
  const dialogOpen = useRef(false);
  dialogOpen.current = Boolean(openedPlan && selected === openedPlan);
  refresh.current = () => {
    current.retry();
    billing.retry();
  };

  useEffect(() => {
    if (!initialPlan) setDismissedPlan(undefined);
  }, [initialPlan]);

  // Wait for fresh server data before opening a selected plan, even when the cache is warm.
  useEffect(() => {
    if (ready && selected) {
      setOpenedPlan(selected);
    }
  }, [ready, selected]);

  // Refresh after returning from checkout or leaving the page open across a renewal boundary.
  useEffect(() => {
    if (!owner) return;

    const onFocus = () => {
      if (!dialogOpen.current) refresh.current();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !dialogOpen.current) refresh.current();
    }, 60_000);

    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [owner]);

  function closeConfirmation(destination?: "/dashboard") {
    setOpenedPlan(undefined);
    setManualPlan(undefined);
    if (initialPlan) {
      setDismissedPlan(initialPlan);
    }
    if (destination) {
      router.replace(destination);
    } else if (initialPlan) {
      router.replace("/dashboard/billing", { scroll: false });
    }
  }

  if (!owner) return <p>Only restaurant owners can manage subscriptions.</p>;

  return (
    <>
      {transaction && (
        <PaymentResult
          key={transaction}
          transaction={transaction}
          close={() => {
            refresh.current();
            router.replace("/dashboard/billing", { scroll: false });
          }}
        />
      )}
      <p className="muted">
        Grow your workspace at your own pace. Sandbox subscriptions are demonstrations, not real
        purchases.
      </p>
      <SubscriptionSummary
        subscription={subscription}
        error={current.error}
        loading={current.loading || billing.loading}
        onRefresh={() => refresh.current()}
      />

      {subscription &&
        subscription.lockedRestaurants + subscription.lockedBranches + subscription.lockedTables >
          0 && <RetentionPanel changed={() => refresh.current()} />}

      {billing.data && !billing.data.configured && (
        <p className="muted">
          Sandbox checkout is unavailable until the store credentials and callback URL are
          configured.
        </p>
      )}
      {selected && !ready && (
        <p role="status" className="muted">
          {current.error || billing.error || "Preparing your selected subscription…"}
        </p>
      )}

      {subscription && subscription.plan !== "FREE" && (
        <section className="panel directory-toolbar">
          <div>
            <h3>Priority complaint inbox</h3>
            <p className="muted">Focus on unresolved low-rating feedback from every location.</p>
          </div>
          <Link className="marketing-button" href="/dashboard/feedback?attention=true">
            Open inbox
          </Link>
        </section>
      )}

      <PlanCards
        current={subscription?.plan}
        renewalAvailable={subscription?.renewalAvailable}
        inGrace={subscription?.lifecycle === "GRACE"}
        onChoose={setManualPlan}
        disabled={!ready || !billing.data?.configured}
      />

      <section className="panel">
        <h3>Sandbox transaction history</h3>
        {billing.data?.transactions.length ? (
          billing.data.transactions.map((payment) => (
            <div className="record" key={payment.id}>
              <div>
                <strong>
                  {payment.plan} · ৳{formatPrice(payment.amount)}
                </strong>
                <small>
                  {payment.id} · {new Date(payment.created_at).toLocaleString("en-BD")}
                </small>
                {payment.status === "REVIEW_REQUIRED" && (
                  <small>
                    Payment verified; subscription unchanged. Contact platform support for
                    reconciliation.
                  </small>
                )}
              </div>
              <Link href={`/dashboard/billing?transaction=${payment.id}`} className="tag">
                {payment.status === "REVIEW_REQUIRED" ? "Review required" : payment.status}
              </Link>
            </div>
          ))
        ) : (
          <p className="muted">{billing.error || "No sandbox transactions yet."}</p>
        )}
      </section>

      {selected && selected === openedPlan && subscription && billing.data && (
        <CheckoutConfirmation
          key={selected}
          selected={selected}
          current={subscription}
          configured={billing.data.configured}
          close={closeConfirmation}
        />
      )}
    </>
  );
}
