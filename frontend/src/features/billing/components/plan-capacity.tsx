import { Building2, Grid2X2, MapPin } from "lucide-react";
import type { Plan } from "../plan-catalog";
import "../styles/plan-capacity.css";

export function PlanCapacity({ plan }: { plan: Plan }) {
  const limits = [
    { label: "Restaurants", value: plan.restaurants, scope: "Per workspace", icon: Building2 },
    {
      label: "Branches",
      value: plan.restaurants * plan.branchesPerRestaurant,
      scope: `${plan.branchesPerRestaurant} per restaurant`,
      icon: MapPin,
    },
    { label: "Tables", value: plan.tablesPerWorkspace, scope: "Per workspace", icon: Grid2X2 },
  ];
  return (
    <dl className="plan-capacity" aria-label="Plan limits">
      {limits.map(({ label, value, scope, icon: Icon }) => (
        <div key={label}>
          <dt>
            <Icon size={14} aria-hidden="true" /> {label}
          </dt>
          <dd>
            <strong>{value}</strong>
            <small>{scope}</small>
          </dd>
        </div>
      ))}
    </dl>
  );
}
