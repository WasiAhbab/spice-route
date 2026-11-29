"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  CreditCard,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import { ApiError, request, type Session } from "@/lib/api";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { SettingsPanel } from "@/features/dashboard/components/settings-panel";
import { useToast } from "@/components/ui/toast";
import { AdminDirectory, type AdminRow, type DirectorySection } from "./admin-directory";

type Overview = {
  metrics: Record<string, number>;
  plans: { plan: string; total: number }[];
  integrations: {
    database: boolean;
    sandboxConfigured: boolean;
    aiConfigured: boolean;
    emailConfigured: boolean;
  };
};

type Section = DirectorySection | "overview" | "settings";
const navigation = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "owners", label: "Owners", Icon: Users },
  { id: "restaurants", label: "Restaurants", Icon: Store },
  { id: "subscriptions", label: "Subscriptions", Icon: Layers },
  { id: "payments", label: "Payments", Icon: CreditCard },
  { id: "notices", label: "Renewal notices", Icon: Bell },
  { id: "activity", label: "Audit log", Icon: Activity },
  { id: "settings", label: "Settings", Icon: Settings },
] as const;

export function AdminWorkspace() {
  const router = useRouter();
  const toast = useToast();
  const [session, setSession] = useState<Session | null>(null);
  const [overview, setOverview] = useState<Overview>();
  const [error, setError] = useState("");
  const [section, setSection] = useState<Section>("overview");
  const [dialog, setDialog] = useState<DialogSpec>();
  const [revision, setRevision] = useState(0);
  const [mobile, setMobile] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await request<Overview>("/manage/admin/platform/overview");
      setOverview(data);
      setError("");
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) router.replace("/admin/login");
      else setError(failure instanceof Error ? failure.message : "Unable to load platform metrics");
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    request<Session>("/auth/me")
      .then((account) => {
        if (!active) return;
        if (account.role !== "ADMIN") {
          router.replace("/admin/login");
          return;
        }
        setSession(account);
        void load();
      })
      .catch((failure) => {
        if (!active) return;
        if (failure instanceof ApiError && failure.status === 401) router.replace("/admin/login");
        else setError("Unable to verify administrator session.");
      });
    return () => {
      active = false;
    };
  }, [router, load]);

  async function updated() {
    setRevision((value) => value + 1);
    await load();
    toast("Platform record updated");
  }

  function manage(row: AdminRow, action: "rename" | "toggle" | "verify") {
    if (action === "verify") {
      setDialog({
        title: "Verify sandbox payment",
        description:
          "Enter the validation ID from the merchant gateway. The server checks the amount, currency, transaction and gateway status before granting any access.",
        submitLabel: "Verify with gateway",
        fields: (
          <label>
            Gateway validation ID
            <input name="validationId" required maxLength={100} autoComplete="off" />
          </label>
        ),
        submit: async (form) => {
          await request(`/manage/admin/platform/payments/${row.id}/verify`, undefined, "POST", {
            validationId: form.get("validationId"),
          });
          await updated();
        },
      });
      return;
    }
    const type = section === "owners" ? "users" : "restaurants";
    const verb = row.active ? "Suspend" : "Reactivate";
    setDialog({
      title: action === "rename" ? `Edit ${row.name}` : `${verb} ${row.name}?`,
      description:
        action === "rename"
          ? "Update registration metadata only."
          : "Changes platform access without deleting any restaurant data. This action is audited.",
      submitLabel: action === "rename" ? "Save name" : verb,
      destructive: action === "toggle" && row.active === true,
      fields:
        action === "rename" ? (
          <label>
            Name
            <input name="name" required maxLength={120} defaultValue={row.name} />
          </label>
        ) : undefined,
      submit: async (form) => {
        const path = `/manage/admin/${type}/${row.id}${action === "rename" ? "/name" : ""}`;
        await request(
          path,
          undefined,
          "PATCH",
          action === "rename" ? { name: form.get("name") } : { active: !row.active },
        );
        await updated();
      },
    });
  }

  if (!session)
    return (
      <main className="center">
        {error ? (
          <div role="alert">
            {error}
            <button onClick={() => location.reload()}>Retry</button>
          </div>
        ) : (
          "Opening platform administration…"
        )}
      </main>
    );

  const heading = navigation.find((item) => item.id === section)?.label;
  return (
    <div className="shell platform-shell">
      <aside className={`sidebar admin-sidebar ${mobile ? "open" : ""}`}>
        <div className="brand">
          <ShieldCheck /> spice route
        </div>
        <p className="eyebrow">PLATFORM ADMINISTRATION</p>
        {navigation.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`nav ${section === id ? "selected" : ""}`}
            onClick={() => {
              setSection(id);
              setMobile(false);
            }}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
        <button
          className="secondary"
          onClick={async () => {
            try {
              await request("/auth/logout", undefined, "POST");
              router.replace("/admin/login");
            } catch (failure) {
              toast(failure instanceof Error ? failure.message : "Sign out failed", "error");
            }
          }}
        >
          <LogOut size={16} /> Sign out
        </button>
      </aside>
      <main className="workspace">
        <header className="top">
          <button
            className="icon-btn mobile"
            aria-label="Menu"
            aria-expanded={mobile}
            onClick={() => setMobile(!mobile)}
          >
            <Menu />
          </button>
          <span>Platform / {heading}</span>
          <span className="tag">ADMIN</span>
        </header>
        <div className="content platform-content">
          <p className="eyebrow">SPICE ROUTE CONTROL CENTER</p>
          <h1>{heading}</h1>
          <p className="muted">
            Platform metadata only. Guest feedback, customer contacts, QR tokens and private AI
            reports are restricted.
          </p>
          {section === "overview" && (
            <>
              <div className="section-head">
                <h3>Platform activity</h3>
                <button className="secondary" onClick={() => void load()}>
                  Refresh
                </button>
              </div>
              {error && <p role="alert">{error}</p>}
              {!overview ? (
                <div className="panel" role="status">
                  Loading platform metrics…
                </div>
              ) : (
                <>
                  <div className="metrics platform-metrics">
                    {[
                      ["Owner accounts", "owners"],
                      ["Restaurants", "restaurants"],
                      ["Branches", "branches"],
                      ["Tables", "tables"],
                      ["Paid subscriptions", "paid_active"],
                      ["In grace period", "grace"],
                      ["Payment review", "reconciliation"],
                      ["AI reports this month", "ai_this_month"],
                      ["Sandbox collections (BDT)", "sandbox_collections"],
                      ["Notice failures", "notice_failures"],
                    ].map(([label, key]) => (
                      <section className="panel metric" key={key}>
                        <span>{label}</span>
                        <strong>
                          {Number(overview.metrics[key] ?? 0).toLocaleString("en-BD")}
                        </strong>
                      </section>
                    ))}
                  </div>
                  <div className="platform-panels">
                    <section className="panel">
                      <h3>Subscription distribution</h3>
                      {overview.plans.length ? (
                        overview.plans.map((plan) => (
                          <div key={plan.plan} className="platform-plan">
                            <div className="section-head">
                              <span>{plan.plan}</span>
                              <strong>{plan.total}</strong>
                            </div>
                            <progress
                              max={Math.max(1, overview.metrics.owners)}
                              value={plan.total}
                              aria-label={`${plan.plan} subscriptions`}
                            />
                          </div>
                        ))
                      ) : (
                        <p>No subscriptions yet.</p>
                      )}
                    </section>
                    <section className="panel">
                      <h3>Integration configuration</h3>
                      <p className="muted">
                        Configuration indicators are not external provider uptime tests.
                      </p>
                      {Object.entries(overview.integrations).map(([key, value]) => (
                        <div className="record" key={key}>
                          <span>
                            {(
                              {
                                database: "Database connection",
                                sandboxConfigured: "Sandbox gateway",
                                aiConfigured: "Gemini AI",
                                emailConfigured: "Renewal email",
                              } as Record<string, string>
                            )[key] ?? key}
                          </span>
                          <span className="tag">{value ? "Configured" : "Not configured"}</span>
                        </div>
                      ))}
                    </section>
                  </div>
                </>
              )}
            </>
          )}
          {section !== "overview" && section !== "settings" && (
            <AdminDirectory key={section} section={section} revision={revision} manage={manage} />
          )}
          {section === "settings" && (
            <SettingsPanel
              session={session}
              onProfile={setSession}
              onSignedOut={() => router.replace("/admin/login")}
            />
          )}
        </div>
      </main>
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(undefined)} />}
    </div>
  );
}
