"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronRight, Menu } from "lucide-react";
import { Brand } from "@/components/brand/brand";
import { QuestInvitation } from "@/features/tutorial/components/quest-invitation";
import { PageCoach } from "@/features/tutorial/components/page-coach";
import { LifecycleBanner } from "@/features/billing/components/lifecycle-banner";
import { useWorkspace } from "../hooks/workspace-context";
import { currentWorkspacePage } from "./workspace-navigation";
import { WorkspaceSidebar } from "./workspace-sidebar";
import "../styles/workspace-shell.css";

const sidebarPreference = "spice-workspace-compact-sidebar";

export function DashboardShell({ children }: { children: ReactNode }) {
  const { session, error, ready, overview } = useWorkspace();
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    try {
      setCompact(localStorage.getItem(sidebarPreference) === "true");
    } catch {}
  }, []);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 780px)");
    function closeOnDesktop() {
      if (!mobile.matches && dialog.current?.open) dialog.current.close();
    }
    mobile.addEventListener("change", closeOnDesktop);
    return () => mobile.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (dialog.current?.open) dialog.current.close();
  }, [path]);

  function toggleSidebar() {
    const next = !compact;
    setCompact(next);
    try {
      localStorage.setItem(sidebarPreference, String(next));
    } catch {}
  }

  function openMenu() {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    setMenuOpen(true);
  }

  function closeMenu() {
    dialog.current?.close();
  }
  const page = currentWorkspacePage(path);
  const PageIcon = page?.Icon;
  const menuPage = path === "/dashboard/menu";
  if (!session || !ready) {
    return (
      <main className="center">
        {error ? (
          <div className="panel">
            <p role="alert">{error}</p>
            <button onClick={() => window.location.reload()}>Retry</button>
          </div>
        ) : (
          <div className="route-loading" role="status">
            <Brand />
            <p>Opening your workspace…</p>
            <div aria-hidden="true" />
          </div>
        )}
      </main>
    );
  }
  return (
    <div className="route-dashboard" data-compact={compact}>
      <a className="route-skip" href="#workspace-content">
        Skip to content
      </a>
      <aside className="route-sidebar">
        <WorkspaceSidebar path={path} compact={compact} onToggle={toggleSidebar} />
      </aside>
      <dialog
        className="route-mobile-nav"
        id="workspace-navigation-drawer"
        ref={dialog}
        aria-label="Workspace navigation"
        onClose={(event) => {
          const open = event.currentTarget.open;
          setMenuOpen(open);
          if (!open) menuButton.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu();
        }}
      >
        <div className="route-drawer-inner">
          <WorkspaceSidebar path={path} active={menuOpen} onClose={closeMenu} />
        </div>
      </dialog>
      <main className="route-workspace" id="workspace-content" tabIndex={-1}>
        <header className="route-top">
          <button
            type="button"
            className="route-nav-toggle"
            ref={menuButton}
            onClick={openMenu}
            aria-label="Open workspace navigation"
            aria-haspopup="dialog"
            aria-controls="workspace-navigation-drawer"
            aria-expanded={menuOpen}
          >
            <Menu size={22} aria-hidden="true" />
          </button>
          <div className="route-crumbs">
            <Link href="/dashboard">Workspace</Link>
            <ChevronRight size={14} aria-hidden="true" />
            <span title={page?.label}>{page?.label ?? "Workspace"}</span>
          </div>
          <div className="route-header-actions">
            <span className="route-role">{session.role.toLowerCase()}</span>
            {!menuPage && (
              <PageCoach
                role={session.role}
                accountId={session.id}
                setup={{
                  hasRestaurant: overview.restaurants.some(
                    (item) => !item.archived && item.active !== false,
                  ),
                  hasBranch: overview.branches.some(
                    (item) => !item.archived && item.active !== false,
                  ),
                }}
              />
            )}
          </div>
        </header>
        <div className="route-content">
          {!page?.customHeading && (
            <div className="route-page-heading" data-motion="enter" key={path}>
              <div>
                <h1>{page?.label ?? "Workspace"}</h1>
                {page?.description && <p>{page.description}</p>}
              </div>
              {PageIcon && (
                <span className="route-heading-mark" aria-hidden="true">
                  <PageIcon size={29} strokeWidth={1.45} />
                </span>
              )}
            </div>
          )}
          {menuPage && (
            <div className="menu-page-guide">
              <PageCoach role={session.role} accountId={session.id} inline />
            </div>
          )}
          {path !== "/dashboard" && <QuestInvitation accountId={session.id} />}
          <LifecycleBanner />
          {children}
        </div>
      </main>
    </div>
  );
}
