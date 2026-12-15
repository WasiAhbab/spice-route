"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import {
  ExternalLink,
  Eye,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Power,
  QrCode,
  RefreshCw,
} from "lucide-react";
import type { TableRow } from "../types";

type Props = {
  table: TableRow;
  busy: boolean;
  onQr?: () => void;
  onRename: () => void;
  onToggle: () => void;
  onRotate: () => void;
};

export function TableDirectoryCard({ table, busy, onQr, onRename, onToggle, onRotate }: Props) {
  const titleId = useId();
  const actionsId = useId();
  const actions = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const anchor = actions.current;
    const options = menu.current;
    if (!expanded || !anchor || !options) return;

    const viewport = window.visualViewport;
    const gap = 8;
    const gutter = 12;
    options.style.setProperty("--table-actions-gap", `${gap}px`);

    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? document.documentElement.clientHeight);
      if (rect.bottom <= top || rect.top >= bottom) {
        setExpanded(false);
        return;
      }

      const below = bottom - rect.bottom - gap - gutter;
      const above = rect.top - top - gap - gutter;
      const naturalHeight = options.scrollHeight + options.offsetHeight - options.clientHeight;
      const openAbove = below < naturalHeight && above > below;

      options.dataset.side = openAbove ? "above" : "below";
      options.style.maxHeight = `${Math.max(0, Math.floor(openAbove ? above : below))}px`;
    };

    function outside(event: PointerEvent) {
      if (!actions.current?.contains(event.target as Node)) setExpanded(false);
    }

    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setExpanded(false);
      trigger.current?.focus({ preventScroll: true });
    }

    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", dismiss);
    window.addEventListener("scroll", position, { capture: true, passive: true });
    window.addEventListener("resize", position);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    position();
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", dismiss);
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
    };
  }, [expanded]);

  function closeActions() {
    trigger.current?.focus({ preventScroll: true });
    setExpanded(false);
  }

  function run(action: () => void) {
    closeActions();
    action();
  }

  return (
    <article className="table-directory-card" aria-labelledby={titleId} data-expanded={expanded}>
      <div className="table-card-heading">
        <span className="table-card-icon">
          <LayoutGrid size={21} aria-hidden="true" />
        </span>
        <h3 id={titleId}>{table.label}</h3>
        <span className="table-card-status" data-active={table.active}>
          <span aria-hidden="true" /> {table.active ? "Enabled" : "Disabled"}
        </span>
      </div>

      <div className="table-card-footer">
        {table.active && onQr ? (
          <button type="button" className="table-card-primary" disabled={busy} onClick={onQr}>
            <QrCode size={17} aria-hidden="true" /> View QR
          </button>
        ) : !table.active ? (
          <button
            type="button"
            className="secondary table-card-primary"
            disabled={busy}
            onClick={onToggle}
          >
            <Power size={17} aria-hidden="true" /> Enable table
          </button>
        ) : (
          <button className="secondary" type="button" disabled={busy} onClick={onRename}>
            <Pencil size={16} aria-hidden="true" /> Rename
          </button>
        )}
        {table.active && table.token && (
          <a
            className="table-card-menu-link"
            href={`/menu/${table.token}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open menu for ${table.label}`}
          >
            Open menu <ExternalLink size={15} aria-hidden="true" />
          </a>
        )}
        <div
          className="table-card-actions"
          ref={actions}
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
              setExpanded(false);
            }
          }}
        >
          <button
            type="button"
            className="secondary table-card-more"
            ref={trigger}
            aria-label={`More actions for ${table.label}`}
            aria-expanded={expanded}
            aria-controls={expanded ? actionsId : undefined}
            disabled={busy}
            onClick={() => setExpanded((open) => !open)}
          >
            <MoreHorizontal size={20} aria-hidden="true" />
          </button>
          {expanded && (
            <div className="table-card-options" id={actionsId} ref={menu}>
              {(onQr || !table.active) && (
                <button type="button" onClick={() => run(onRename)}>
                  <Pencil size={16} aria-hidden="true" /> Rename table
                </button>
              )}
              {table.active && table.token && (
                <a
                  href={`/feedback/${table.token}/preview`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Preview feedback form for ${table.label}`}
                  onClick={closeActions}
                >
                  <Eye size={16} aria-hidden="true" /> Feedback preview
                </a>
              )}
              {table.active && (
                <button type="button" onClick={() => run(onToggle)}>
                  <Power size={16} aria-hidden="true" /> Disable table
                </button>
              )}
              {onQr && (
                <button type="button" onClick={() => run(onRotate)}>
                  <RefreshCw size={16} aria-hidden="true" /> Regenerate QR
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
