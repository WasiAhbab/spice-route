"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Leaf,
  LayoutDashboard,
  Store,
  QrCode,
  MessageSquare,
  Sparkles,
  Users,
  LogOut,
  Menu,
  Settings,
  CreditCard,
} from "lucide-react";
import { LifecycleBanner } from "@/features/billing/components/lifecycle-banner";
import { useWorkspace } from "../hooks/workspace-context";

const navigation = [
  { label: "Overview", path: "/dashboard", Icon: LayoutDashboard },
  { label: "Restaurants", path: "/dashboard/restaurants", Icon: Store },
  { label: "Tables & QR", path: "/dashboard/tables", Icon: QrCode },
  { label: "Feedback", path: "/dashboard/feedback", Icon: MessageSquare },
  { label: "AI insights", path: "/dashboard/insights", Icon: Sparkles },
  { label: "Managers", path: "/dashboard/managers", Icon: Users, owner: true },
  { label: "Subscription", path: "/dashboard/billing", Icon: CreditCard, owner: true },
  { label: "Settings", path: "/dashboard/settings", Icon: Settings },
];

export function DashboardShell({ children }: { children: ReactNode }) {
  const { session, error, ready, signOut } = useWorkspace();
  const path = usePathname();
  const [mobile, setMobile] = useState(false);
  if (!session || !ready)
    return (
      <main className="center">
        {error ? (
          <div role="alert">
            {error}
            <button onClick={() => window.location.reload()}>Retry</button>
          </div>
        ) : (
          <div className="workspace-loading">Opening workspace…</div>
        )}
      </main>
    );
  const active = navigation.find((n) => n.path === path)?.label || "Workspace";
  return (
    <div className="shell">
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <Link className="brand" href="/dashboard">
          <Leaf /> spice route
        </Link>
        <p className="eyebrow">WORKSPACE</p>
        {navigation
          .filter((n) => !n.owner || session.role === "OWNER")
          .map(({ label, path: href, Icon }) => (
            <Link
              key={href}
              className={`nav ${path === href ? "selected" : ""}`}
              href={href}
              aria-current={path === href ? "page" : undefined}
              onClick={() => setMobile(false)}
            >
              <Icon size={19} />
              {label}
            </Link>
          ))}
        <div className="side-bottom">
          <div className="avatar">{session.name.slice(0, 1).toUpperCase()}</div>
          <div>
            <strong>{session.name}</strong>
            <small>{session.role.toLowerCase()}</small>
          </div>
          <button className="icon-btn" aria-label="Sign out" onClick={() => void signOut()}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <main className="workspace">
        <header className="top">
          <button
            className="icon-btn mobile"
            onClick={() => setMobile(!mobile)}
            aria-expanded={mobile}
            aria-label="Menu"
          >
            <Menu />
          </button>
          <span>Workspace / {active}</span>
          <span className="tag">{session.role}</span>
        </header>
        <div className="content">
          <p className="eyebrow">GUEST EXPERIENCE / {active.toUpperCase()}</p>
          <h1>{active === "Overview" ? "Your guest experience." : active}</h1>
          <LifecycleBanner />
          {children}
        </div>
      </main>
    </div>
  );
}
