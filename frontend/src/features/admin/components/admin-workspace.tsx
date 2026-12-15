"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronRight, Menu, ShieldCheck, X } from "lucide-react";
import { ApiError, request, type Session } from "@/lib/api";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { PageCoach } from "@/features/tutorial/components/page-coach";
import { QuestInvitation } from "@/features/tutorial/components/quest-invitation";
import { SettingsPanel } from "@/features/dashboard/components/settings-panel";
import { useToast } from "@/components/ui/toast";
import { PlatformOverviewPanel, type PlatformOverview } from "./platform-overview";
import { AdminDirectory, type AdminAction, type AdminRow } from "./admin-directory";
import { AdminNavigation, adminHref, adminSection, adminSections } from "./admin-navigation";
import "../styles/admin-workspace.css";
import "../styles/admin-directory.css";

export function AdminWorkspace() {
  const router = useRouter();
  const toast = useToast();
  const [session, setSession] = useState<Session>();
  const [sessionError, setSessionError] = useState("");
  const [overview, setOverview] = useState<PlatformOverview>();
  const [overviewError, setOverviewError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>();
  const [hash, setHash] = useState("");
  const [dialog, setDialog] = useState<DialogSpec>();
  const [revision, setRevision] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const focusHeading = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const section = adminSection(hash);
  const { label, description, Icon } = adminSections[section];
  const initialStatus = new URLSearchParams(hash.split("?")[1]).get("status") ?? "";
  const returnToLogin = useCallback(() => router.replace("/admin/login"), [router]);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      setOverview(await request<PlatformOverview>("/manage/admin/platform/overview"));
      setLastUpdated(new Date().toISOString());
      setOverviewError("");
    } catch (failure) {
      if (failure instanceof ApiError && (failure.status === 401 || failure.status === 403)) {
        returnToLogin();
      } else {
        setOverviewError(
          failure instanceof Error ? failure.message : "Unable to load platform metrics.",
        );
      }
    } finally {
      setRefreshing(false);
    }
  }, [returnToLogin]);

  useEffect(() => {
    const syncHash = () => {
      focusHeading.current = true;
      setHash(window.location.hash);
    };
    setHash(window.location.hash);
    window.addEventListener("hashchange", syncHash);
    const compact = window.matchMedia("(max-width: 850px)");
    const closeWideMenu = () => {
      if (!compact.matches) drawer.current?.close();
    };
    compact.addEventListener("change", closeWideMenu);
    return () => {
      window.removeEventListener("hashchange", syncHash);
      compact.removeEventListener("change", closeWideMenu);
    };
  }, []);

  useEffect(() => {
    if (focusHeading.current && heading.current) {
      focusHeading.current = false;
      window.scrollTo({ top: 0, behavior: "instant" });
      heading.current.focus({ preventScroll: true });
    }
  }, [hash, session]);

  useEffect(() => {
    const controller = new AbortController();
    request<Session>("/auth/me", undefined, "GET", undefined, {}, controller.signal)
      .then((account) => {
        if (controller.signal.aborted) return;
        if (account.role === "ADMIN") {
          setSession(account);
          void load();
        } else {
          returnToLogin();
        }
      })
      .catch((failure) => {
        if (controller.signal.aborted) return;
        if (failure instanceof ApiError && failure.status === 401) returnToLogin();
        else setSessionError("Unable to verify your administrator session.");
      });
    return () => controller.abort();
  }, [returnToLogin, load]);

  async function signOut() {
    setSigningOut(true);
    try {
      await request("/auth/logout", undefined, "POST");
      drawer.current?.close();
      returnToLogin();
    } catch (failure) {
      toast(failure instanceof Error ? failure.message : "Sign-out failed.", "error");
      setSigningOut(false);
    }
  }

  function updated() {
    setRevision((value) => value + 1);
    void load();
    toast("Platform record updated");
  }

  function manage(row: AdminRow, action: AdminAction) {
    if (action === "verify") {
      setDialog({
        title: "Verify sandbox payment",
        description:
          "Use the validation ID from your merchant gateway to check the transaction, amount, currency, and payment status.",
        submitLabel: "Verify with gateway",
        fields: (
          <label>
            Gateway validation ID
            <input name="validationId" required maxLength={100} autoComplete="off" />
          </label>
        ),
        submit: async (form) => {
          const validationId = String(form.get("validationId") ?? "").trim();
          if (!validationId) throw new Error("Enter a gateway validation ID.");
          await request(`/manage/admin/platform/payments/${row.id}/verify`, undefined, "POST", {
            validationId,
          });
          updated();
        },
      });
      return;
    }

    const type = section === "owners" ? "users" : "restaurants";
    const rename = action === "rename";
    const verb = row.active ? "Suspend" : "Reactivate";
    setDialog({
      title: rename ? `Edit ${row.name}` : `${verb} ${row.name}?`,
      description: rename
        ? "Update the name shown across the platform."
        : "This changes platform access and keeps the record and its data. The change appears in the audit log.",
      submitLabel: rename ? "Save name" : verb,
      destructive: !rename && row.active === true,
      fields: rename ? (
        <label>
          Name
          <input name="name" required maxLength={120} defaultValue={row.name} />
        </label>
      ) : undefined,
      submit: async (form) => {
        const name = String(form.get("name") ?? "").trim();
        if (rename && !name) throw new Error("Enter a name.");
        const path = `/manage/admin/${type}/${row.id}${rename ? "/name" : ""}`;
        await request(path, undefined, "PATCH", rename ? { name } : { active: !row.active });
        updated();
      },
    });
  }

  if (!session) {
    return (
      <main className="admin-initial">
        <div className="admin-initial-card">
          <span className="admin-metric-icon">
            <ShieldCheck size={24} aria-hidden="true" />
          </span>
          {sessionError ? (
            <div role="alert">
              <h1>{sessionError}</h1>
              <button
                type="button"
                className="admin-control"
                onClick={() => window.location.reload()}
              >
                Try again
              </button>
            </div>
          ) : (
            <h1 role="status">Opening platform administration…</h1>
          )}
        </div>
      </main>
    );
  }

  const nav = {
    section,
    account: session.name,
    signingOut,
    onNavigate: () => drawer.current?.close(),
    onSignOut: () => void signOut(),
  };
  return (
    <div className="admin-shell">
      <a
        className="admin-skip"
        href="#platform-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("platform-content")?.focus();
        }}
      >
        Skip to main content
      </a>
      <aside className="admin-rail">
        <AdminNavigation {...nav} />
      </aside>
      <dialog
        ref={drawer}
        id="admin-navigation"
        className="admin-mobile-nav"
        aria-label="Platform navigation"
        onClose={() => setMenuOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}
      >
        <div className="admin-drawer-inner">
          <button
            type="button"
            className="admin-drawer-close"
            aria-label="Close navigation"
            onClick={() => drawer.current?.close()}
          >
            <X size={21} aria-hidden="true" />
          </button>
          <AdminNavigation {...nav} />
        </div>
      </dialog>
      <div className="admin-workspace">
        <header className="admin-topbar">
          <div className="admin-location">
            <button
              type="button"
              className="admin-control admin-menu-trigger"
              aria-label="Open platform navigation"
              aria-controls="admin-navigation"
              data-tutorial="admin-payments admin-settings"
              aria-expanded={menuOpen}
              onClick={() => {
                drawer.current?.showModal();
                setMenuOpen(true);
              }}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <a href={adminHref("overview")}>Platform</a>
            <ChevronRight size={14} aria-hidden="true" />
            <span>{label}</span>
          </div>
          <span className="admin-role">
            <ShieldCheck size={15} aria-hidden="true" /> <span>Administrator</span>
          </span>
          <PageCoach section={section} role="ADMIN" accountId={session.id} inline />
        </header>
        <main id="platform-content" className="admin-content" tabIndex={-1}>
          <header
            className={section === "overview" ? "admin-hero" : "admin-page-intro"}
            key={`intro-${section}`}
          >
            {section !== "overview" && (
              <span className="admin-page-icon">
                <Icon size={26} strokeWidth={1.7} aria-hidden="true" />
              </span>
            )}
            <div>
              {section === "overview" && (
                <span className="admin-hero-kicker">
                  <ShieldCheck size={15} aria-hidden="true" /> Spice Route administration
                </span>
              )}
              <h1 ref={heading} tabIndex={-1}>
                {section === "overview" ? "Platform overview" : label}
              </h1>
              <p>{description}</p>
              {section === "overview" && (
                <a className="admin-hero-link" href={adminHref("owners")}>
                  Open owner directory <ArrowRight size={16} aria-hidden="true" />
                </a>
              )}
            </div>
          </header>
          <div className="admin-view" key={section}>
            {section === "overview" && (
              <PlatformOverviewPanel
                overview={overview}
                error={overviewError}
                refresh={() => void load()}
                refreshing={refreshing}
                updated={lastUpdated}
              />
            )}
            {section !== "overview" && section !== "settings" && (
              <AdminDirectory
                key={initialStatus}
                section={section}
                initialStatus={initialStatus}
                revision={revision}
                manage={manage}
                onSessionExpired={returnToLogin}
              />
            )}
            {section === "settings" && (
              <SettingsPanel
                session={session}
                onProfile={setSession}
                onSignedOut={returnToLogin}
                showIdentity={false}
              />
            )}
          </div>
          <QuestInvitation accountId={session.id} role="ADMIN" />
          <footer className="admin-privacy">
            <ShieldCheck size={15} aria-hidden="true" /> Platform access covers account and billing
            records. Guest feedback, contacts, QR tokens, and private reports are restricted.
          </footer>
        </main>
      </div>
      {dialog && (
        <ResourceDialog
          className="admin-resource-dialog"
          spec={dialog}
          close={() => setDialog(undefined)}
        />
      )}
    </div>
  );
}
