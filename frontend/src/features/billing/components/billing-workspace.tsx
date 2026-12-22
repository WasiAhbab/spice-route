"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  CircleHelp,
  CheckCircle2,
  FlaskConical,
  MessageSquareWarning,
  ReceiptText,
  Wallet,
} from "lucide-react";
import { hostedCheckoutUrl, paymentPath, paymentStatus } from "../checkout";
import "../styles/billing-workspace.css";
import { useRouter } from "next/navigation";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { RetentionPanel } from "./retention-panel";
import { PaymentResult } from "./payment-result";
import { PlanCards } from "./plan-cards";
import { CheckoutConfirmation } from "./checkout-confirmation";
import { DemoWorkspace } from "./demo-workspace";
import { SubscriptionSummary } from "./subscription-summary";
import { formatPrice, plans, type PlanName } from "../plan-catalog";
import { formatSubscriptionDate, type Billing, type Subscription } from "../types";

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
  const [demoPlan, setDemoPlan] = useState<PlanName>();
  const demoKey = session?.id ? `spice-demo-plan:${session.id}` : undefined;

  useEffect(() => {
    if (!demoKey) return;
    try {
      const saved = window.sessionStorage.getItem(demoKey);
      setDemoPlan(saved === "PRO" || saved === "ENTERPRISE" ? saved : undefined);
    } catch {
      setDemoPlan(undefined);
    }
  }, [demoKey]);

  function activateDemo(plan: PlanName) {
    setDemoPlan(plan);
    if (demoKey) {
      try {
        window.sessionStorage.setItem(demoKey, plan);
      } catch {
        // The preview still works when browser storage is unavailable.
      }
    }
  }

  function clearDemo() {
    setDemoPlan(undefined);
    if (demoKey) {
      try {
        window.sessionStorage.removeItem(demoKey);
      } catch {
        // No stored preview to remove.
      }
    }
  }

  const subscription = current.data;
  const configured = Boolean(billing.data?.configured && billing.data.mode !== "LOCAL");
  const pending = configured
    ? billing.data?.transactions.find(
        (entry) =>
          entry.channel === "SSLCOMMERZ" &&
          entry.resumable &&
          hostedCheckoutUrl(entry.checkout_url),
      )
    : undefined;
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
    <div className="billing-workspace">
      {transaction && (
        <PaymentResult
          key={transaction}
          transaction={transaction}
          configured={configured}
          close={() => {
            refresh.current();
            router.replace("/dashboard/billing", { scroll: false });
          }}
        />
      )}
      <section
        className="billing-hero spice-banner"
        aria-labelledby="billing-intro-title"
        data-motion="enter"
      >
        <div className="billing-hero-copy">
          <span className="billing-hero-icon">
            <Wallet size={23} aria-hidden="true" />
          </span>
          <div>
            <h2 id="billing-intro-title">Plan &amp; billing</h2>
            <p>See what your workspace includes, compare plans, and track payments.</p>
          </div>
        </div>
        <nav aria-label="Billing shortcuts">
          <a href="#workspace-plans">
            Compare plans <ArrowDown size={15} aria-hidden="true" />
          </a>
          <a href="#payment-activity">
            Payment activity <ArrowDown size={15} aria-hidden="true" />
          </a>
        </nav>
      </section>

      <SubscriptionSummary
        subscription={subscription}
        error={current.error}
        loading={current.loading}
        onRefresh={() => refresh.current()}
      />

      {demoPlan && (
        <section className="billing-banner" role="status">
          <CheckCircle2 aria-hidden="true" />
          <div>
            <strong>{plans.find((plan) => plan.id === demoPlan)?.name} demo active</strong>
            <p>Preview status for this browser session. Your actual subscription is unchanged.</p>
          </div>
          <button
            type="button"
            className="secondary"
            onClick={() =>
              document
                .getElementById("subscription-demo")
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          >
            View demo below
          </button>
          <button type="button" className="secondary" onClick={clearDemo}>
            End demo
          </button>
        </section>
      )}
      {(demoPlan === "PRO" || demoPlan === "ENTERPRISE") && (
        <DemoWorkspace key={`demo-${demoPlan}`} plan={demoPlan} onPlanChange={activateDemo} />
      )}

      {subscription &&
        subscription.lockedRestaurants + subscription.lockedBranches + subscription.lockedTables >
          0 && <RetentionPanel changed={() => refresh.current()} />}

      {billing.error ? (
        <div className="billing-banner" role="alert">
          <CircleHelp aria-hidden="true" />
          <div>
            <strong>Payment activity could not load</strong>
            <p>{billing.error}</p>
          </div>
          <button type="button" className="secondary" onClick={billing.retry}>
            Retry
          </button>
        </div>
      ) : (
        billing.data && (
          <div className="billing-banner">
            <FlaskConical aria-hidden="true" />
            <div>
              <strong>
                {configured ? "SSLCOMMERZ sandbox" : "SSLCOMMERZ sandbox unavailable"}
              </strong>
              <p>
                {configured
                  ? "Complete your subscription on the SSLCOMMERZ test payment page."
                  : "Connect a SSLCOMMERZ sandbox store to enable subscription checkout on this server."}
              </p>
            </div>
            {pending && pending.id !== transaction && (
              <Link className="marketing-button" href={paymentPath(pending.id)}>
                Resume checkout <ArrowUpRight size={16} />
              </Link>
            )}
          </div>
        )
      )}
      {selected && !ready && (
        <p role="status" className="muted">
          {current.error || billing.error || "Preparing your selected subscription…"}
        </p>
      )}

      {subscription && subscription.plan !== "FREE" && (
        <section className="billing-banner billing-priority">
          <MessageSquareWarning aria-hidden="true" />
          <div>
            <h3>Priority complaint inbox</h3>
            <p className="muted">Focus on unresolved low-rating feedback from every location.</p>
          </div>
          <Link className="marketing-button" href="/dashboard/feedback?attention=true">
            Open inbox <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </section>
      )}

      <section
        id="workspace-plans"
        className="billing-plans"
        aria-labelledby="workspace-plans-title"
      >
        <div className="billing-section-heading">
          <h2 id="workspace-plans-title">Workspace plans</h2>
          <p>All prices are in BDT. Paid plans renew manually.</p>
        </div>
        <PlanCards
          current={subscription?.plan}
          demoPlan={demoPlan}
          renewalAvailable={subscription?.renewalAvailable}
          inGrace={subscription?.lifecycle === "GRACE"}
          onChoose={setManualPlan}
          disabled={!ready}
        />
      </section>
      <section
        id="payment-activity"
        className="panel billing-activity"
        aria-labelledby="payment-activity-title"
      >
        <div className="billing-section-heading">
          <h2 id="payment-activity-title">Payment activity</h2>
          <p>Open a transaction to check its status or resume checkout.</p>
        </div>
        {billing.data?.transactions.length ? (
          <ul className="billing-ledger">
            {billing.data.transactions.map((payment) => (
              <li key={payment.id}>
                <Link href={paymentPath(payment.id)} className="billing-ledger-row">
                  <span className="billing-ledger-icon">
                    <ReceiptText size={19} aria-hidden="true" />
                  </span>
                  <span className="billing-ledger-meta">
                    <strong>
                      {plans.find((plan) => plan.id === payment.plan)?.name ?? payment.plan}
                    </strong>
                    <small>
                      {formatSubscriptionDate(payment.created_at)} ·{" "}
                      {payment.channel === "LOCAL" ? "Archived local test" : "SSLCOMMERZ sandbox"}
                    </small>
                  </span>
                  <strong className="billing-ledger-price">৳{formatPrice(payment.amount)}</strong>
                  <span className="billing-ledger-status" data-status={payment.status}>
                    {paymentStatus(payment)}
                  </span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="billing-empty" role="status">
            {billing.loading
              ? "Loading payment activity…"
              : billing.error
                ? "Payment activity is unavailable."
                : "Your test transactions will appear here."}
          </p>
        )}
      </section>

      {selected && selected === openedPlan && subscription && billing.data && (
        <CheckoutConfirmation
          key={selected}
          selected={selected}
          current={subscription}
          configured={configured}
          onDemoActivate={activateDemo}
          close={closeConfirmation}
        />
      )}
    </div>
  );
}
