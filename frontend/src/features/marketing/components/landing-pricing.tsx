import Link from "next/link";
import { ArrowRight, Check, CreditCard } from "lucide-react";
import { formatPrice, planPath, plans } from "@/features/billing/plan-catalog";
import { PlanCapacity } from "@/features/billing/components/plan-capacity";

export function LandingPricing() {
  return (
    <section className="marketing-pricing" id="pricing" aria-labelledby="pricing-title">
      <div className="marketing-container marketing-section">
        <div className="marketing-section-intro" data-reveal>
          <p className="marketing-kicker">Plans & pricing</p>
          <h2 id="pricing-title">A plan for every stage.</h2>
          <p>Start free and choose a plan as your team, tables, and locations grow.</p>
        </div>
        <div className="marketing-plan-grid">
          {plans.map((plan) => (
            <article className="marketing-plan" data-featured={plan.id === "PRO"} key={plan.id}>
              <h3>{plan.name}</h3>
              <p>{plan.description}</p>
              <div className="marketing-plan-price">
                <strong>৳{formatPrice(plan.price)}</strong>
                <span>{plan.price ? "/ month" : "forever"}</span>
              </div>
              <PlanCapacity plan={plan} />
              <p className="marketing-plan-inclusion">
                <Check size={16} aria-hidden="true" /> {plan.ai} new AI reports per month
              </p>
              <Link
                className={plan.id === "PRO" ? "marketing-button" : "marketing-outline"}
                href={planPath("/register", plan.id)}
              >
                {plan.id === "FREE" ? "Start for free" : `Choose ${plan.name}`}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
        <p className="marketing-pricing-note">
          <CreditCard size={18} aria-hidden="true" /> Prices are in BDT. Paid checkout is in test
          mode and won’t charge you.
        </p>
      </div>
    </section>
  );
}
