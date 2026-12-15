"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { FileText, LayoutGrid, Plus, Search, SearchX, X } from "lucide-react";
import type { TableRow } from "../types";
import { TableDirectoryCard } from "./table-directory-card";
import "../styles/table-directory.css";

const statuses = [
  { id: "all", label: "All" },
  { id: "enabled", label: "Enabled" },
  { id: "disabled", label: "Disabled" },
] as const;

const byTableLabel = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export type TableFilters = { search: string; status: (typeof statuses)[number]["id"] };
export const allTables: TableFilters = { search: "", status: "all" };

type Props = {
  branch: string;
  branchName?: string;
  tables: TableRow[];
  busy: boolean;
  loading: boolean;
  error: string;
  filters: TableFilters;
  onFilter: (filters: TableFilters) => void;
  onRetry: () => void;
  setup: ReactNode;
  onSheet?: () => void;
  onQr?: (table: TableRow) => void;
  onRename: (table: TableRow) => void;
  onToggle: (table: TableRow) => void;
  onRotate: (table: TableRow) => void;
};

export function TableDirectory({
  branch,
  branchName,
  tables,
  busy,
  loading,
  error,
  filters,
  onFilter,
  onRetry,
  setup,
  onSheet,
  onQr,
  onRename,
  onToggle,
  onRotate,
}: Props) {
  const setupId = useId();
  const [adding, setAdding] = useState(false);
  const headingId = useId();
  const searchField = useRef<HTMLInputElement>(null);
  const search = filters.search.trim().toLocaleLowerCase();
  const enabled = tables.filter((table) => table.active).length;
  const counts = { all: tables.length, enabled, disabled: tables.length - enabled };
  const matches = tables
    .filter(
      (table) =>
        table.label.toLocaleLowerCase().includes(search) &&
        (filters.status === "all" || table.active === (filters.status === "enabled")),
    )
    .sort((first, second) => byTableLabel.compare(first.label, second.label));
  const narrowed = !!search || filters.status !== "all";

  function reset(nextFilters: TableFilters) {
    onFilter(nextFilters);
    searchField.current?.focus();
  }

  return (
    <section className="panel table-directory" aria-labelledby={headingId}>
      <div className="table-directory-header">
        <div>
          <h2 id={headingId}>Table directory</h2>
          <p>
            {branchName
              ? `${enabled} of ${tables.length} tables enabled at ${branchName}`
              : "Choose a branch to manage tables."}
          </p>
        </div>
        <div className="directory-tools">
          {onSheet && (
            <button
              type="button"
              className="secondary"
              disabled={busy || !enabled}
              onClick={onSheet}
            >
              <FileText size={17} aria-hidden="true" /> View QR sheet
            </button>
          )}
          <button
            type="button"
            data-tutorial="table"
            disabled={busy || !branch}
            aria-controls={setupId}
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
          >
            {adding ? <X size={19} aria-hidden="true" /> : <Plus size={19} aria-hidden="true" />}
            {adding ? "Hide form" : "Add table"}
          </button>
        </div>
      </div>
      <div id={setupId} hidden={!adding} className="directory-setup">
        {setup}
      </div>

      {tables.length > 0 && (
        <div className="table-directory-toolbar">
          <div className="table-directory-search">
            <Search size={18} aria-hidden="true" />
            <input
              ref={searchField}
              type="search"
              aria-label="Search tables"
              placeholder="Search by table label"
              value={filters.search}
              onChange={(event) => onFilter({ ...filters, search: event.target.value })}
            />
            {filters.search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => reset({ ...filters, search: "" })}
              >
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="table-status-filters" role="group" aria-label="Filter tables by status">
            {statuses.map(({ id, label }) => (
              <button
                type="button"
                key={id}
                aria-pressed={filters.status === id}
                onClick={() => onFilter({ ...filters, status: id })}
              >
                {label} <span>{counts[id]}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="table-directory-message" role="alert">
          <p>{error}</p>
          <button type="button" className="secondary" onClick={onRetry}>
            Retry tables
          </button>
        </div>
      )}
      {loading && (
        <p className="table-directory-message" role="status">
          Loading tables…
        </p>
      )}
      {matches.length ? (
        <>
          <p className="table-filter-result" role="status">
            {narrowed ? `Showing ${matches.length} of ${tables.length} tables` : ""}
          </p>
          <div className="table-directory-grid">
            {matches.map((table) => (
              <TableDirectoryCard
                key={table.id}
                table={table}
                busy={busy}
                onQr={onQr ? () => onQr(table) : undefined}
                onRename={() => onRename(table)}
                onToggle={() => onToggle(table)}
                onRotate={() => onRotate(table)}
              />
            ))}
          </div>
        </>
      ) : (
        !loading &&
        !error && (
          <div className="table-directory-empty">
            <div className="table-card-icon">
              {narrowed ? (
                <SearchX size={22} aria-hidden="true" />
              ) : (
                <LayoutGrid size={22} aria-hidden="true" />
              )}
            </div>
            <h3>
              {!branch ? "Choose a branch" : narrowed ? "No matching tables" : "No tables yet"}
            </h3>
            <p>
              {!branch
                ? "Select a branch to see its tables."
                : narrowed
                  ? "Try a different label or status."
                  : "Select Add table to set up your first seat."}
            </p>
            {narrowed && (
              <button type="button" className="secondary" onClick={() => reset(allTables)}>
                Clear filters
              </button>
            )}
          </div>
        )
      )}
    </section>
  );
}
