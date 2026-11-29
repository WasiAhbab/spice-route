"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, ShieldAlert, XCircle } from "lucide-react";
import { useWorkspace } from "@/features/dashboard/hooks/workspace-context";
import { request } from "@/lib/api";
import { formatPrice, plans } from "../plan-catalog";
import { formatSubscriptionDate, type Payment, type Subscription } from "../types";

type Result = { payment: Payment; subscription: Subscription };

export function PaymentResult({ transaction, close }: { transaction: string; close: () => void }) {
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
        if (data.payment.status === "PAID" && !notified.current) {
          notified.current = true;
          void refreshRef.current().catch(() => {
            /* Result remains verified; dashboard can be refreshed manually. */
          });
        }
        // Only the owner-scoped, persisted transaction can establish success.
        if (data.payment.status === "PENDING" && ++attempts < 15) timer = setTimeout(check, 4000);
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
  const paid = status === "PAID";
  const failed = status === "FAILED" || status === "CANCELLED";
  const review = status === "REVIEW_REQUIRED";
  const plan = plans.find((item) => item.id === payment?.plan)?.name;
  const current = plans.find((item) => item.id === result?.subscription.plan)?.name;
  const Icon = paid ? CheckCircle2 : failed ? XCircle : review ? ShieldAlert : Clock3;
  const title = paid
    ? result?.subscription.plan === payment?.plan && result?.subscription.lifecycle === "ACTIVE"
      ? `Your ${plan} plan is active!`
      : "Payment verified!"
    : status === "CANCELLED"
      ? "Payment canceled"
      : failed
        ? "Payment unsuccessful"
        : review
          ? "Payment needs review"
          : "Verifying your payment";
  const description = paid
    ? `Your ${plan} payment was successful. Your current subscription is ${current}.`
    : failed
      ? "Your previous plan is unchanged. You can return to billing and try again."
      : review
        ? "Payment was verified, but the subscription was not extended. Contact platform support with this reference."
        : "Your plan remains unchanged until verification completes. Please avoid making another payment while this is pending.";

  return (
    <section
      className={`panel payment-result ${paid ? "result-success" : failed ? "result-failed" : "result-pending"}`}
      aria-live="polite"
    >
      <div className="result-symbol">
        <Icon size={40} strokeWidth={1.6} />
      </div>
      <p className="eyebrow">SANDBOX PAYMENT</p>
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
            <dd>{status?.replaceAll("_", " ")}</dd>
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
          !failed && <button onClick={() => setRefresh((value) => value + 1)}>Check status</button>
        )}
        <button className="secondary" onClick={close}>
          {failed ? "Return to billing" : "View billing"}
        </button>
      </div>
      <small>No real money is charged in sandbox mode.</small>
    </section>
  );
}
