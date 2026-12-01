"use client";

import { Check, ShieldCheck } from "lucide-react";
import { useRef } from "react";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";
import { hostedCheckoutUrl } from "../checkout";
import { formatPrice, planBenefits, planRank, plans, type PlanName } from "../plan-catalog";
import { formatSubscriptionDate, type Subscription } from "../types";
import { PlanCapacity } from "./plan-capacity";

type Props = {
  selected: PlanName;
  current: Subscription;
  configured: boolean;
  close: (destination?: "/dashboard") => void;
};

export function CheckoutConfirmation({ selected, current, configured, close }: Props) {
  const freeConfirmed = useRef(false);
  const redirecting = useRef(false);
  const plan = plans.find((entry) => entry.id === selected)!;
  const downgrade = planRank(selected) < planRank(current.plan);
  const renewal = selected === current.plan && selected !== "FREE";
  const locked = renewal && !current.renewalAvailable;
  const free = selected === "FREE" && current.plan === "FREE";
  const canPay = selected !== "FREE" && !downgrade && !locked && configured;

  let description: string;
  let title = `Choose ${plan.name}`;

  if (free) {
    title = "Your Free workspace is ready";
    description = "Your Free plan is already active. No payment or card is required.";
  } else if (downgrade) {
    title = `Keep your active ${current.plan === "PRO" ? "Pro" : "Enterprise"} plan`;
    description =
      "Your existing paid subscription remains active until it expires. You can choose a lower plan after the grace period.";
  } else if (locked) {
    title = `${plan.name} is already active`;
    description = current.renewalOpensAt
      ? `You can renew from ${formatSubscriptionDate(current.renewalOpensAt)} (Dhaka time), during the final five days of your subscription.`
      : "Renewal is available only during the final five days.";
  } else if (!configured) {
    title = `${plan.name} plan details`;
    description = "SSLCOMMERZ sandbox payments are unavailable on this server.";
  } else {
    title = renewal ? `Renew ${plan.name}` : `Choose ${plan.name}`;
    description = renewal
      ? "Your payment extends your existing subscription by one month. No remaining time is lost."
      : current.plan === "FREE"
        ? "Your new monthly subscription starts after successful payment verification."
        : "Upgrading starts a new monthly period immediately after payment, without proration.";
  }

  async function continueCheckout() {
    if (free) {
      freeConfirmed.current = true;
      return;
    }

    const result = await request<{ url: string; channel?: string }>(
      "/billing/checkout",
      undefined,
      "POST",
      { plan: selected },
    );
    const destination = result.channel === "LOCAL" ? undefined : hostedCheckoutUrl(result.url);

    if (!destination)
      throw new Error("Unexpected checkout destination. Open payment activity to retry.");

    redirecting.current = true;
    window.location.assign(destination);
  }

  const spec: DialogSpec = {
    title,
    description,
    ...(free || canPay
      ? {
          submitLabel: free ? "Start using Spice Route" : "Continue to payment",
          submit: continueCheckout,
        }
      : { dismissLabel: "Back to plans" }),
    fields: (
      <div className="checkout-plan-details">
        <div className="checkout-plan-price">
          <div>
            <small>Selected plan</small>
            <strong>{plan.name}</strong>
          </div>
          <div className="plan-price">
            ৳{formatPrice(plan.price)} <small>{plan.price ? "/ month" : "forever"}</small>
          </div>
        </div>
        <PlanCapacity plan={plan} />
        <ul className="checkout-feature-list">
          {planBenefits(plan).map((feature) => (
            <li key={feature}>
              <Check size={15} aria-hidden="true" />
              {feature}
            </li>
          ))}
        </ul>
        {canPay && (
          <p className="checkout-sandbox-note">
            <ShieldCheck size={18} aria-hidden="true" />
            SSLCOMMERZ sandbox uses test payment details.
          </p>
        )}
      </div>
    ),
  };

  return (
    <ResourceDialog
      spec={spec}
      close={() => {
        if (!redirecting.current) {
          close(freeConfirmed.current ? "/dashboard" : undefined);
        }
      }}
    />
  );
}
