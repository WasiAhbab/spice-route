"use client";

import Link from "next/link";
import { Building2, Check, Leaf, Store, X } from "lucide-react";
import {
  formatPrice,
  planBenefits,
  planPath,
  planRank,
  plans,
  type PlanName,
} from "../plan-catalog";
import { PlanCapacity } from "./plan-capacity";

type PlanCardsProps = {
  current?: PlanName;
  onChoose?: (plan: PlanName) => void;
  disabled?: boolean;
  renewalAvailable?: boolean;
  inGrace?: boolean;
  demoPlan?: PlanName;
};

const planIcons = { FREE: Leaf, PRO: Store, ENTERPRISE: Building2 };

const unavailableFeatures: Record<PlanName, string[]> = {
  FREE: [
    "Priority complaint inbox",
    "More than 2 restaurants",
    "60 monthly AI reports",
    "Enterprise capacity",
  ],
  PRO: ["300 monthly AI reports"],
  ENTERPRISE: [],
};

export function PlanCards({
  current,
  onChoose,
  disabled = false,
  renewalAvailable = false,
  inGrace = false,
  demoPlan,
}: PlanCardsProps) {
  return (
    <div className="plan-grid">
      {plans.map((plan) => {
        const PlanIcon = planIcons[plan.id];
        const active = current === plan.id;
        const renewal = active && plan.id !== "FREE";
        const downgrade = current !== undefined && planRank(plan.id) < planRank(current);
        const blocked =
          disabled || downgrade || plan.id === "FREE" || (renewal && !renewalAvailable);
        const label = active
          ? plan.id === "FREE"
            ? "Current plan"
            : renewalAvailable
              ? "Renew plan"
              : "Renewal locked"
          : downgrade
            ? "Available after expiry"
            : `Choose ${plan.name}`;

        return (
          <article
            className={`plan-card ${active ? "active-plan" : plan.id === "PRO" ? "recommended-plan" : ""}`}
            key={plan.id}
            data-plan={onChoose ? plan.id : undefined}
            data-motion={onChoose ? "enter" : undefined}
          >
            {onChoose && (
              <span className="billing-plan-icon">
                <PlanIcon size={22} strokeWidth={1.65} aria-hidden="true" />
              </span>
            )}
            <div className="plan-heading">
              <h3>{plan.name}</h3>
              {active ? (
                <span className="tag subscription-active">
                  <Check size={13} /> {inGrace ? "Grace access" : "Active plan"}
                </span>
              ) : demoPlan === plan.id ? (
                <span className="tag subscription-active">
                  <Check size={13} /> Demo active
                </span>
              ) : plan.id === "PRO" ? (
                <span className="tag">Recommended</span>
              ) : null}
            </div>

            <p className="muted">{plan.description}</p>
            <div className="plan-price">
              ৳{formatPrice(plan.price)} <small>{plan.price ? "/ month" : "forever"}</small>
            </div>

            <PlanCapacity plan={plan} />
            <ul className="plan-features">
              {planBenefits(plan).map((feature) => (
                <li key={feature}>
                  <Check size={15} />
                  {feature}
                </li>
              ))}
              {unavailableFeatures[plan.id].map((feature) => (
                <li className="plan-unavailable" key={feature}>
                  <X size={15} />
                  <s>{feature}</s>
                </li>
              ))}
              {plan.id === "ENTERPRISE" && (
                <li>
                  <Check size={15} /> Highest workspace limits
                </li>
              )}
            </ul>

            {onChoose ? (
              <button type="button" disabled={blocked} onClick={() => onChoose(plan.id)}>
                {label}
              </button>
            ) : (
              <Link className="marketing-button" href={planPath("/register", plan.id)}>
                Get started {plan.id === "FREE" ? "free" : `with ${plan.name}`}
              </Link>
            )}
          </article>
        );
      })}
    </div>
  );
}
