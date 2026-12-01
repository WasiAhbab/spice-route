import { Building2, Grid2X2, MapPin, Sparkles, type LucideIcon } from "lucide-react";
import type { Subscription } from "../types";
import "../styles/plan-capacity.css";

export function CapacityNote({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number;
}) {
  return (
    <p className="capacity-note">
      <span>{label}</span>
      <strong>
        {used} / {limit} used
      </strong>
      <span>{Math.max(0, limit - used)} available</span>
    </p>
  );
}

type MeterProps = {
  label: string;
  used: number;
  limit: number;
  note: string;
  icon: LucideIcon;
};

function CapacityMeter({ label, used, limit, note, icon: Icon }: MeterProps) {
  const remaining = Math.max(0, limit - used);
  return (
    <div className="capacity-meter" data-full={limit > 0 && remaining === 0}>
      <span className="capacity-label">
        <Icon size={16} aria-hidden="true" />
        {label}
      </span>
      <div className="capacity-count">
        <strong>{used}</strong>
        <span> / {limit}</span>
      </div>
      {limit > 0 && (
        <progress aria-label={`${label} usage`} value={Math.min(used, limit)} max={limit} />
      )}
      <small>
        <b>{remaining} available</b> · {note}
      </small>
    </div>
  );
}

export function WorkspaceCapacity({ subscription }: { subscription: Subscription }) {
  const { branchCapacity, branchesUsed, tablesUsed } = subscription;
  return (
    <div className="workspace-capacity" aria-label="Workspace capacity" role="group">
      <CapacityMeter
        icon={Building2}
        label="Restaurants"
        used={subscription.restaurantsUsed}
        limit={subscription.restaurantLimit}
        note="Workspace limit"
      />
      {branchCapacity !== undefined && branchesUsed !== undefined && (
        <CapacityMeter
          icon={MapPin}
          label="Branches"
          used={branchesUsed}
          limit={branchCapacity}
          note={`${subscription.branchLimit} per restaurant`}
        />
      )}
      {tablesUsed !== undefined && (
        <CapacityMeter
          icon={Grid2X2}
          label="Tables"
          used={tablesUsed}
          limit={subscription.tableLimit}
          note="Shared across branches"
        />
      )}
      <CapacityMeter
        icon={Sparkles}
        label="AI reports"
        used={subscription.aiUsed}
        limit={subscription.aiLimit}
        note={`Resets ${subscription.resetDate}`}
      />
    </div>
  );
}
