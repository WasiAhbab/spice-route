"use client";

import { Check, ShieldCheck } from "lucide-react";
import { useRef } from "react";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";
import { formatPrice, planFeatures, planRank, plans, type PlanName } from "../plan-catalog";
import { formatSubscriptionDate, type Subscription } from "../types";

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

  let description = "Review your selected subscription before continuing.";
  let title = `Choose ${plan.name}`;
  let submitLabel = "Close";

  if (free) {
    title = "Your Free workspace is ready";
    description = "Your Free plan is already active. No payment or card is required.";
    submitLabel = "Start using Spice Route";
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
    description =
      "Sandbox checkout is temporarily unavailable. Your current plan remains unchanged.";
  } else if (canPay) {
    title = renewal ? `Renew ${plan.name}` : `Choose ${plan.name}`;
    description = renewal
      ? "Your payment extends your existing subscription by one month. No remaining time is lost."
      : current.plan === "FREE"
        ? "Your new monthly subscription starts after successful payment verification."
        : "Upgrading starts a new monthly period immediately after payment, without proration.";
    submitLabel = "Continue to payment";
  }

  const spec: DialogSpec = {
    title,
    description,
    submitLabel,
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
        <ul className="checkout-feature-list">
          {planFeatures(plan).map((feature) => (
            <li key={feature}>
              <Check size={15} aria-hidden="true" />
              {feature}
            </li>
          ))}
        </ul>
        {canPay && (
          <p className="checkout-sandbox-note">
            <ShieldCheck size={18} aria-hidden="true" />
            Sandbox payment. No real money is charged.
          </p>
        )}
      </div>
    ),
    submit: async () => {
      if (free) {
        freeConfirmed.current = true;
        return;
      }
      if (!canPay) return;

      const result = await request<{ url: string }>("/billing/checkout", undefined, "POST", {
        plan: selected,
      });
      const url = new URL(result.url);

      // Never redirect to a payment URL outside the trusted sandbox gateway.
      if (
        url.protocol !== "https:" ||
        url.hostname !== "sandbox.sslcommerz.com" ||
        url.username ||
        url.password ||
        (url.port && url.port !== "443")
      ) {
        throw new Error("Unexpected checkout URL.");
      }

      redirecting.current = true;
      window.location.assign(url.href);
    },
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
