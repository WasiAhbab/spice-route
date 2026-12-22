"use client";

import { useState } from "react";
import {
  Building2,
  ChartNoAxesCombined,
  FlaskConical,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { plans, type PlanName } from "../plan-catalog";
import "../styles/demo-workspace.css";

const sections = [
  { id: "overview", label: "Overview", icon: ChartNoAxesCombined },
  { id: "locations", label: "Locations", icon: Building2 },
  { id: "feedback", label: "Guest feedback", icon: MessageSquare },
  { id: "insights", label: "AI insights", icon: Sparkles },
] as const;

const locations = ["Gulshan", "Banani", "Dhanmondi", "Uttara", "Bashundhara", "Mirpur"];

export function DemoWorkspace({
  plan,
  onPlanChange,
}: {
  plan: "PRO" | "ENTERPRISE";
  onPlanChange: (plan: PlanName) => void;
}) {
  const [section, setSection] = useState<(typeof sections)[number]["id"]>("overview");
  const [location, setLocation] = useState(locations[0]);
  const selected = plans.find((entry) => entry.id === plan)!;
  const visibleLocations = locations.slice(0, plan === "ENTERPRISE" ? 6 : 3);

  return (
    <section className="demo-workspace" id="subscription-demo" aria-label="Subscription demo">
      <header className="demo-header">
        <span className="demo-badge">
          <FlaskConical size={16} /> Demo workspace
        </span>
      </header>
      <section className="demo-intro">
        <div>
          <p className="demo-eyebrow">Spice Route · Sample workspace</p>
          <h2>{selected.name} workspace preview</h2>
          <p>
            Explore a sample restaurant operation. Changes here do not affect your real workspace.
          </p>
        </div>
        <span className="demo-active">● {selected.name} demo active</span>
      </section>
      <nav className="demo-nav" aria-label="Demo sections">
        {sections.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={section === id ? "page" : undefined}
            onClick={() => setSection(id)}
          >
            <Icon size={18} aria-hidden="true" /> {label}
          </button>
        ))}
      </nav>
      {section === "overview" && (
        <section className="demo-panel">
          <h3>Workspace overview</h3>
          <p>Sample activity across your restaurant group.</p>
          <div className="demo-stats">
            <article>
              <small>Sample locations</small>
              <strong>{visibleLocations.length}</strong>
            </article>
            <article>
              <small>Monthly AI report capacity</small>
              <strong>{selected.ai}</strong>
            </article>
            <article>
              <small>Workspace table capacity</small>
              <strong>{selected.tablesPerWorkspace}</strong>
            </article>
          </div>
        </section>
      )}
      {section === "locations" && (
        <section className="demo-panel">
          <h3>Sample locations</h3>
          <p>Choose a location to explore its example activity.</p>
          <div className="demo-location-list">
            {visibleLocations.map((name, index) => (
              <button
                type="button"
                key={name}
                aria-pressed={location === name}
                onClick={() => setLocation(name)}
              >
                <Building2 size={18} /> {name} <small>{index + 2} sample tables</small>
              </button>
            ))}
          </div>
          <p role="status">
            Showing sample activity for <strong>{location}</strong>.
          </p>
        </section>
      )}
      {section === "feedback" && (
        <section className="demo-panel">
          <h3>Guest feedback</h3>
          <p>Example feedback from your sample restaurants.</p>
          <article className="demo-example">
            <strong>★★★★★ · Gulshan</strong>
            <p>“The service was quick and the menu was easy to browse.”</p>
          </article>
          <article className="demo-example">
            <strong>★★★☆☆ · Banani</strong>
            <p>“The food was great. We waited a little longer for drinks.”</p>
          </article>
        </section>
      )}
      {section === "insights" && (
        <section className="demo-panel">
          <h3>Sample AI insights</h3>
          <p>Illustrative report for the selected plan. No AI request is made.</p>
          <article className="demo-example">
            <strong>Service timing</strong>
            <p>Sample feedback suggests reviewing drink preparation during busy periods.</p>
          </article>
          <p>
            {selected.ai} reports per month in the {selected.name} plan.
          </p>
        </section>
      )}
      <footer className="demo-footer">
        <span>Explore another plan</span>
        {(["PRO", "ENTERPRISE"] as PlanName[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={plan === id}
            onClick={() => {
              onPlanChange(id);
              setSection("overview");
              setLocation(locations[0]);
            }}
          >
            {id === "PRO" ? "Pro" : "Enterprise"}
          </button>
        ))}
      </footer>
    </section>
  );
}
