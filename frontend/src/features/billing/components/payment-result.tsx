"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Clock3, ShieldAlert, XCircle } from "lucide-react";
import { useWorkspace } from "@/features/dashboard/hooks/workspace-context";
import { request } from "@/lib/api";
import { hostedCheckoutUrl, paymentStatus } from "../checkout";
import { formatPrice, plans } from "../plan-catalog";
import { formatSubscriptionDate, type Payment, type Subscription } from "../types";

type Result = { payment: Payment; subscription: Subscription };

type Props = {
  transaction: string;
  configured: boolean;
  close: () => void;
};

export function PaymentResult({ transaction, configured, close }: Props) {
  const { refresh: refreshWorkspace } = useWorkspace();
  const refreshRef = useRef(refreshWorkspace);
  refreshRef.current = refreshWorkspace;
  const notified = useRef(false);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;

    async function check() {
      try {
        const data = await request<Result>(`/billing/result/${encodeURIComponent(transaction)}`);
        if (cancelled) return;
        setResult(data);
        setError("");
        if (
          data.payment.status === "PAID" &&
          data.payment.channel !== "LOCAL" &&
          !notified.current
        ) {
          notified.current = true;
          void refreshRef.current().catch(() => {
            /* Result remains verified; dashboard can be refreshed manually. */
          });
        }
        // Only the owner-scoped, persisted transaction can establish success.
        if (
          data.payment.status === "PENDING" &&
          data.payment.channel !== "LOCAL" &&
          ++attempts < 15
        )
          timer = setTimeout(check, 4000);
      } catch (failure) {
        if (!cancelled)
          setError(failure instanceof Error ? failure.message : "Unable to check payment.");
      }
    }
    void check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [transaction, refresh]);

  const payment = result?.payment;
  const status = payment?.status;
  const archived = payment?.channel === "LOCAL";
  const hostedUrl =
    configured && !archived && payment?.resumable
      ? hostedCheckoutUrl(payment.checkout_url)
      : undefined;
  const paid = status === "PAID" && !archived;
  const failed = status === "FAILED" || status === "CANCELLED";
  const review = status === "REVIEW_REQUIRED";
  const plan = plans.find((item) => item.id === payment?.plan)?.name;
  const current = plans.find((item) => item.id === result?.subscription.plan)?.name;
  const Icon = paid ? CheckCircle2 : failed ? XCircle : review ? ShieldAlert : Clock3;
  let title = "Verifying your payment";
  let description = "Wait for SSLCOMMERZ verification before starting another payment.";
  if (archived) {
    title = "Archived local test";
    description = "Choose a plan to start a new checkout with SSLCOMMERZ.";
  } else if (error && !result) {
    title = "Payment details unavailable";
    description = "Check the status again or return to payment activity.";
  } else if (paid) {
    title =
      result?.subscription.plan === payment?.plan && result?.subscription.lifecycle === "ACTIVE"
        ? `Your ${plan} plan is active!`
        : "Payment verified";
    description = `Your ${plan} payment was successful. Your current subscription is ${current}.`;
  } else if (failed) {
    title = status === "CANCELLED" ? "Payment canceled" : "Payment unsuccessful";
    description = "Return to billing to start a new checkout.";
  } else if (review) {
    title = "Payment needs review";
    description =
      "Your subscription is awaiting review. Contact platform support with this payment reference before trying again.";
  } else if (payment?.checkout_expired) {
    title = "Checkout link expired";
    description =
      "If you submitted payment, check its status before starting another checkout. Otherwise, choose a plan to get a new link.";
  } else if (hostedUrl) {
    title = "Checkout in progress";
    description = "Return to SSLCOMMERZ to finish this checkout or check the payment status.";
  }

  return (
    <section
      className={`panel payment-result ${paid ? "result-success" : failed ? "result-failed" : "result-pending"}`}
      aria-live="polite"
    >
      <div className="result-symbol motion-stamp" key={status ?? "checking"}>
        <Icon size={40} strokeWidth={1.6} />
      </div>
      <p className="eyebrow">{archived ? "Payment activity" : "SSLCOMMERZ sandbox"}</p>
      <h2>{title}</h2>
      <p className="muted">{description}</p>
      {error && <p role="alert">{error}</p>}
      {payment && (
        <dl className="result-details">
          <div>
            <dt>Selected plan</dt>
            <dd>{plan}</dd>
          </div>
          <div>
            <dt>Test amount</dt>
            <dd>৳{formatPrice(payment.amount)}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{paymentStatus(payment)}</dd>
          </div>
          {paid && result?.subscription.expiresAt && (
            <div>
              <dt>Current expiry</dt>
              <dd>{formatSubscriptionDate(result.subscription.expiresAt)}</dd>
            </div>
          )}
          <div>
            <dt>Reference</dt>
            <dd className="result-reference">{payment.id}</dd>
          </div>
        </dl>
      )}
      <div className="result-actions">
        {paid ? (
          <Link className="marketing-button" href="/dashboard">
            Go to dashboard
          </Link>
        ) : (
          !failed &&
          !archived &&
          !review && <button onClick={() => setRefresh((value) => value + 1)}>Check status</button>
        )}
        {hostedUrl && (
          <a className="marketing-button" href={hostedUrl}>
            Resume checkout <ArrowUpRight size={16} />
          </a>
        )}
        <button className="secondary" onClick={close}>
          {failed ? "Return to billing" : "View billing"}
        </button>
      </div>
      {!archived && <small>SSLCOMMERZ sandbox uses test payment details.</small>}
    </section>
  );
}
