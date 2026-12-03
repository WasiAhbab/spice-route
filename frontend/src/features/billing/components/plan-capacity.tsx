import { MapPinned, Store, UtensilsCrossed } from "lucide-react";
import type { Plan } from "../plan-catalog";
import "../styles/plan-capacity.css";

export function PlanCapacity({ plan }: { plan: Plan }) {
  const limits = [
    {
      kind: "restaurants",
      label: "Restaurants",
      value: plan.restaurants,
      scope: "Workspace limit",
      icon: Store,
    },
    {
      kind: "branches",
      label: "Branches",
      value: plan.restaurants * plan.branchesPerRestaurant,
      scope: `Up to ${plan.branchesPerRestaurant} per restaurant`,
      icon: MapPinned,
    },
    {
      kind: "tables",
      label: "Tables",
      value: plan.tablesPerWorkspace,
      scope: "Across all branches",
      icon: UtensilsCrossed,
    },
  ];
  return (
    <div className="plan-capacity">
      <dl className="plan-limit-grid" aria-label="Plan limits">
        {limits.map(({ kind, label, value, scope, icon: Icon }) => (
          <div className="plan-limit" data-kind={kind} key={kind}>
            <dt>
              <span className="plan-limit-icon">
                <Icon size={16} strokeWidth={1.85} aria-hidden="true" />
              </span>
              {label}
            </dt>
            <dd>
              <strong>{value}</strong>
              <small>{scope}</small>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
