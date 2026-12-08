"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { LogOut, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Brand } from "@/components/brand/brand";
import { useWorkspace } from "../hooks/workspace-context";
import { workspaceNavigation } from "./workspace-navigation";
import "../styles/workspace-navigation.css";

type SidebarProps = {
  path: string;
  compact?: boolean;
  active?: boolean;
  onToggle?: () => void;
  onClose?: () => void;
};

export function WorkspaceSidebar({
  path,
  compact = false,
  active = true,
  onToggle,
  onClose,
}: SidebarProps) {
  const { session, signOut } = useWorkspace();
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const list = nav.current;
    if (!active || !list) return;
    const revealCurrent = () => {
      const current = list.querySelector('[aria-current="page"]');
      if (!current || !list.clientHeight) return;
      const visible = list.getBoundingClientRect();
      const row = current.getBoundingClientRect();
      if (row.top < visible.top + 6) list.scrollTop += row.top - visible.top - 6;
      else if (row.bottom > visible.bottom - 6) list.scrollTop += row.bottom - visible.bottom + 6;
    };
    revealCurrent();
    const resize = new ResizeObserver(revealCurrent);
    resize.observe(list);
    return () => resize.disconnect();
  }, [active, path]);

  if (!session) return null;
  const toggleLabel = compact ? "Expand sidebar" : "Collapse sidebar";

  return (
    <>
      <div className="route-sidebar-brand">
        {onClose && (
          <button
            type="button"
            className="route-sidebar-control route-sidebar-close"
            aria-label="Close navigation"
            onClick={onClose}
          >
            <X size={21} aria-hidden="true" />
          </button>
        )}
        <Brand href="/dashboard" onNavigate={onClose} />
        {onToggle && (
          <button
            type="button"
            className="route-sidebar-control route-sidebar-toggle"
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={onToggle}
          >
            {compact ? (
              <PanelLeftOpen size={18} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={18} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      <nav ref={nav} aria-label="Workspace navigation" className="route-sidebar-links">
        {workspaceNavigation.map(({ label, pages }) => (
          <div className="route-nav-group" key={label} role="group" aria-label={label}>
            <p aria-hidden="true">{label}</p>
            <ul role="list">
              {pages
                .filter((page) => !page.owner || session.role === "OWNER")
                .map(({ label, path: href, Icon }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      onNavigate={onClose}
                      aria-current={path === href ? "page" : undefined}
                      aria-label={compact ? label : undefined}
                      title={compact ? label : undefined}
                    >
                      <span className="route-nav-icon" aria-hidden="true">
                        <Icon size={18} strokeWidth={1.75} />
                      </span>
                      <span className="route-nav-label">{label}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="route-sidebar-account">
        <span className="route-sidebar-avatar" title={session.name} aria-hidden="true">
          {Array.from(session.name.trim())[0]?.toUpperCase()}
        </span>
        <div className="route-sidebar-user">
          <strong title={session.name}>{session.name}</strong>
          <small>{session.role.toLowerCase()}</small>
        </div>
        <button
          type="button"
          className="route-sidebar-control"
          aria-label="Sign out"
          title="Sign out"
          onClick={() => void signOut()}
        >
          <LogOut size={18} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
