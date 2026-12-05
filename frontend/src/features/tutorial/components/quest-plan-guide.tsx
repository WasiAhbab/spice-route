"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  ChartNoAxesColumnIncreasing,
  Grid2X2,
  MapPin,
  Sparkles,
  Store,
} from "lucide-react";
import { plans, type PlanName } from "@/features/billing/plan-catalog";
import { questCopy, type QuestLanguage } from "../locale";
import { GuidePortrait } from "./guide-art";

const metrics = {
  restaurants: { label: "Restaurants", Icon: Store },
  branchesPerRestaurant: { label: "Branches per restaurant", Icon: MapPin },
  tablesPerWorkspace: { label: "Tables across workspace", Icon: Grid2X2 },
  ai: { label: "New AI reports per month", Icon: Sparkles },
} as const;

type Metric = keyof typeof metrics;
const metricKeys = Object.keys(metrics) as Metric[];

const guideNotes = {
  FREE: {
    label: "Free",
    Icon: Store,
    Cooky: "Set up a small dining room and try the whole service flow from scan to served.",
    Gingy: "Start collecting guest feedback. Check your table allowance before printing QR codes.",
  },
  PRO: {
    label: "Pro",
    Icon: ChartNoAxesColumnIncreasing,
    Cooky: "Give a growing team room for more tables and branches without splitting the workspace.",
    Gingy:
      "If you review guest feedback each week, look at how many new AI reports you can create.",
  },
  ENTERPRISE: {
    label: "Enterprise",
    Icon: Building2,
    Cooky: "Plan for service across a larger group of restaurants and branches.",
    Gingy: "Count tables across all your locations. Each restaurant has its own branch allowance.",
  },
} as const;

export function QuestPlanGuide({
  language,
  mascots,
}: {
  language: QuestLanguage;
  mascots: boolean;
}) {
  const { t, number } = questCopy(language);
  const id = useId();
  const [selected, setSelected] = useState<PlanName>("FREE");
  const [metric, setMetric] = useState<Metric>("tablesPerWorkspace");
  const current = plans.find((plan) => plan.id === selected) ?? plans[0];
  const notes = guideNotes[current.id];
  const maximum = Math.max(...plans.map((plan) => plan[metric]));
  const MetricIcon = metrics[metric].Icon;

  return (
    <section className="quest-plan-story" id="plan-guide" aria-labelledby={`${id}-title`}>
      <header className="quest-plan-head">
        <div>
          <p className="tutorial-eyebrow">
            <Sparkles size={17} aria-hidden="true" /> {t("Compare plan allowances")}
          </p>
          <h3 id={`${id}-title`}>{t("Find room for your next table.")}</h3>
          <p>{t("Pick a plan to hear both guides, then compare the allowance you care about.")}</p>
        </div>
        {mascots && (
          <div className="quest-plan-mascots">
            <GuidePortrait speaker="Cooky" />
            <GuidePortrait speaker="Gingy" />
          </div>
        )}
      </header>
      <div className="quest-plan-body">
        <fieldset className="quest-plan-selector">
          <legend>{t("Choose a plan to explore")}</legend>
          <div className="quest-plan-options">
            {plans.map((plan) => {
              const { label, Icon } = guideNotes[plan.id];
              return (
                <label className="quest-plan-option" key={plan.id} data-plan={plan.id}>
                  <input
                    type="radio"
                    name={`${id}-plan`}
                    value={plan.id}
                    checked={selected === plan.id}
                    onChange={() => setSelected(plan.id)}
                  />
                  <span>
                    <Icon size={19} aria-hidden="true" />
                    <strong>{t(label)}</strong>
                    <span className="quest-plan-price">
                      ৳{number(plan.price)} <small>{t("Per month")}</small>
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="quest-plan-content">
          <div className="quest-plan-notes" aria-live="polite">
            <div key={current.id} className="quest-plan-notes-inner">
              <h4>{t(notes.label)}</h4>
              {(["Cooky", "Gingy"] as const).map((speaker) => (
                <div className="quest-plan-note" data-speaker={speaker} key={speaker}>
                  {mascots && <GuidePortrait speaker={speaker} />}
                  <p>
                    <strong>{t(speaker)}</strong>
                    {t(notes[speaker])}
                  </p>
                </div>
              ))}
              <dl className="quest-plan-allowances">
                {metricKeys.map((key) => {
                  const { label, Icon } = metrics[key];
                  return (
                    <div key={key}>
                      <dt>
                        <Icon size={16} aria-hidden="true" /> {t(label)}
                      </dt>
                      <dd>{number(current[key])}</dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </div>
          <div className="quest-plan-chart">
            <label htmlFor={`${id}-metric`}>
              <MetricIcon size={18} aria-hidden="true" /> {t("Compare an allowance")}
            </label>
            <select
              id={`${id}-metric`}
              value={metric}
              onChange={(event) => setMetric(event.target.value as Metric)}
            >
              {metricKeys.map((key) => (
                <option key={key} value={key}>
                  {t(metrics[key].label)}
                </option>
              ))}
            </select>
            <ul aria-label={t(metrics[metric].label)}>
              {plans.map((plan) => (
                <li key={plan.id} data-selected={plan.id === selected}>
                  <div>
                    <span>{t(guideNotes[plan.id].label)}</span>
                    <strong>{number(plan[metric])}</strong>
                  </div>
                  <span aria-hidden="true" className="quest-plan-bar">
                    <span style={{ width: `${(100 * plan[metric]) / maximum}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            <p>
              {t(
                "Restaurants and tables are workspace-wide. Branch limits apply to each restaurant.",
              )}
            </p>
          </div>
        </div>
        <footer>
          <Link className="tutorial-text-link" href="/#pricing">
            {t("View pricing")} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </footer>
      </div>
    </section>
  );
}
