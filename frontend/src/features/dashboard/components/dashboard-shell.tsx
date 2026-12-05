"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import { LogOut, Menu, X } from "lucide-react";
import { Brand } from "@/components/brand/brand";
import { QuestInvitation } from "@/features/tutorial/components/quest-invitation";
import { PageCoach } from "@/features/tutorial/components/page-coach";
import { LifecycleBanner } from "@/features/billing/components/lifecycle-banner";
import { useWorkspace } from "../hooks/workspace-context";
import { currentWorkspacePage, workspaceNavigation } from "./workspace-navigation";
import "../styles/workspace-shell.css";

function WorkspaceNavigation({ path, close }: { path: string; close?: () => void }) {
  const { session, signOut } = useWorkspace();
  if (!session) return null;
  return (
    <>
      <div className="route-sidebar-brand">
        <Brand href="/dashboard" />
        {close && (
          <button
            type="button"
            className="route-sidebar-control"
            aria-label="Close navigation"
            onClick={close}
          >
            <X size={22} />
          </button>
        )}
      </div>
      <nav aria-label="Workspace navigation" className="route-sidebar-links">
        {workspaceNavigation.map((group) => (
          <div className="route-nav-group" key={group.label}>
            <p>{group.label}</p>
            {group.pages
              .filter((page) => !page.owner || session.role === "OWNER")
              .map(({ label, path: href, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={close}
                  aria-current={path === href ? "page" : undefined}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </Link>
              ))}
          </div>
        ))}
      </nav>
      <div className="route-sidebar-account">
        <span className="route-sidebar-avatar" aria-hidden="true">
          {session.name.slice(0, 1).toUpperCase()}
        </span>
        <div>
          <strong>{session.name}</strong>
          <small>{session.role.toLowerCase()}</small>
        </div>
        <button
          type="button"
          className="route-sidebar-control"
          aria-label="Sign out"
          onClick={() => void signOut()}
        >
          <LogOut size={18} />
        </button>
      </div>
    </>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const { session, error, ready, overview } = useWorkspace();
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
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
    <div className="route-dashboard">
      <a className="route-skip" href="#workspace-content">
        Skip to content
      </a>
      <aside className="route-sidebar">
        <WorkspaceNavigation path={path} />
      </aside>
      <dialog className="route-mobile-nav" ref={dialog} aria-label="Workspace navigation">
        <WorkspaceNavigation path={path} close={() => dialog.current?.close()} />
      </dialog>
      <main className="route-workspace" id="workspace-content" tabIndex={-1}>
        <header className="route-top">
          <button
            type="button"
            className="route-nav-toggle"
            onClick={() => dialog.current?.showModal()}
            aria-label="Open workspace navigation"
            aria-haspopup="dialog"
          >
            <Menu size={23} />
          </button>
          <span>
            <Link href="/dashboard">Workspace</Link>
            {page && <span> / {page.label}</span>}
          </span>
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
          <QuestInvitation accountId={session.id} />
          <LifecycleBanner />
          {children}
        </div>
      </main>
    </div>
  );
}
