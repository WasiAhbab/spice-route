import {
  Activity,
  Bell,
  CreditCard,
  LayoutDashboard,
  Layers3,
  LogOut,
  Settings2,
  ShieldCheck,
  Store,
  UsersRound,
} from "lucide-react";
import { Brand } from "@/components/brand/brand";
import { initials } from "@/features/dashboard/components/workspace-identity";

export const adminSections = {
  overview: {
    label: "Overview",
    description: "Monitor accounts, locations, subscriptions, and services across Spice Route.",
    Icon: LayoutDashboard,
  },
  owners: {
    label: "Owners",
    description: "Find owner accounts, update display names, and manage platform access.",
    Icon: UsersRound,
  },
  restaurants: {
    label: "Restaurants",
    description: "Review restaurant ownership, branch capacity, and access across the platform.",
    Icon: Store,
  },
  subscriptions: {
    label: "Subscriptions",
    description: "Review plan assignments, expiry dates, and workspaces in their grace period.",
    Icon: Layers3,
  },
  payments: {
    label: "Payments",
    description:
      "Track sandbox transactions and verify gateway records when a payment needs checking.",
    Icon: CreditCard,
  },
  notices: {
    label: "Renewal notices",
    description: "Track renewal email delivery and identify notices that need attention.",
    Icon: Bell,
  },
  activity: {
    label: "Audit log",
    description: "See who changed platform access, edited a record, or verified a payment.",
    Icon: Activity,
  },
  settings: {
    label: "Settings",
    description: "Manage your administrator profile, password, and Restaurant guide preferences.",
    Icon: Settings2,
  },
} as const;

export type AdminSection = keyof typeof adminSections;
export type DirectorySection = Exclude<AdminSection, "overview" | "settings">;

const groups = [
  { label: "Workspace", sections: ["overview", "owners", "restaurants"] },
  { label: "Billing", sections: ["subscriptions", "payments", "notices"] },
  { label: "Administration", sections: ["activity", "settings"] },
] as const;

export function adminSection(hash: string): AdminSection {
  const key = hash.slice(1).split("?", 1)[0];
  return Object.hasOwn(adminSections, key) ? (key as AdminSection) : "overview";
}

export function adminHref(section: AdminSection, filter = "") {
  return `#${section}${filter ? `?${new URLSearchParams({ status: filter })}` : ""}`;
}

export function AdminNavigation({
  section,
  account,
  signingOut,
  onNavigate,
  onSignOut,
}: {
  section: AdminSection;
  account: string;
  signingOut: boolean;
  onNavigate: (section: AdminSection) => void;
  onSignOut: () => void;
}) {
  return (
    <>
      <div className="admin-nav-brand">
        <Brand />
        <span>
          <ShieldCheck size={14} aria-hidden="true" /> Platform administration
        </span>
      </div>
      <nav className="admin-nav-list" aria-label="Platform sections">
        {groups.map(({ label, sections }) => (
          <div className="admin-nav-group" key={label}>
            <p>{label}</p>
            {sections.map((id) => {
              const { Icon, label: name } = adminSections[id];
              return (
                <a
                  key={id}
                  href={adminHref(id)}
                  data-tutorial={
                    id === "payments"
                      ? "admin-payments"
                      : id === "settings"
                        ? "admin-settings"
                        : undefined
                  }
                  aria-current={section === id ? "page" : undefined}
                  onClick={() => onNavigate(id)}
                >
                  <Icon size={17} aria-hidden="true" /> {name}
                </a>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="admin-nav-account">
        <span className="admin-avatar" aria-hidden="true">
          {initials(account)}
        </span>
        <span className="admin-nav-name">
          <strong>{account}</strong>
          <small>Platform admin</small>
        </span>
        <button
          type="button"
          className="admin-sign-out"
          aria-label="Sign out"
          title="Sign out"
          disabled={signingOut}
          onClick={onSignOut}
        >
          <LogOut size={17} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
