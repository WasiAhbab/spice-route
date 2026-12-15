"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown, RefreshCw, SlidersHorizontal } from "lucide-react";
import { useWorkspace, useWorkspaceQuery } from "../hooks/workspace-context";
import { useDateRange } from "../hooks/date-range";
import type { OverviewSummary, Row } from "../types";
import { OverviewStart } from "./overview-start";
import { OverviewPanel } from "./overview-panel";
import "../styles/overview.css";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function OverviewSection() {
  const { overview } = useWorkspace();
  const { from, to, setFrom, setTo } = useDateRange();
  const [expanded, setExpanded] = useState(false);
  const filterId = useId();
  const [selection, setSelection] = useState({ restaurant: "", branch: "", table: "", rating: "" });
  const selectedRestaurant = overview.restaurants.find((item) => item.id === selection.restaurant);
  const locations = overview.branches.filter(
    (item) => !selectedRestaurant || item.restaurant_id === selectedRestaurant.id,
  );
  const selectedBranch = locations.find((item) => item.id === selection.branch);
  const branch = selectedBranch?.id ?? "";
  const tables = useWorkspaceQuery<Row[]>(branch ? `/manage/tables/${branch}` : null);
  const selectedTable = tables.data?.find((item) => item.id === selection.table);
  const table = selectedTable?.id ?? "";
  const hasBranches = overview.branches.length > 0;
  const canReport = hasBranches && Boolean(from && to && from <= to);
  const parameters = new URLSearchParams({ from, to });
  for (const [key, value] of Object.entries({
    restaurant: selectedRestaurant?.id,
    branch,
    table,
    rating: selection.rating,
  })) {
    if (value) parameters.set(key, value);
  }
  const path = canReport ? `/analytics/overview?${parameters}` : null;
  const summary = useWorkspaceQuery<OverviewSummary>(path);
  const refresh = summary.retry;
  useEffect(() => {
    if (!path) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) refresh();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [path, refresh]);
  const names = new Map(overview.restaurants.map((item) => [item.id, item.name]));
  const scope = selectedBranch?.name ?? selectedRestaurant?.name ?? "All restaurants";
  const appliedFilters = [
    scope,
    selectedTable?.label,
    selection.rating && `${selection.rating} ${selection.rating === "1" ? "star" : "stars"}`,
    canReport ? dateLabel.formatRange(new Date(from), new Date(to)) : "Choose a date range",
  ].filter(Boolean);

  return (
    <div className="location-overview">
      <OverviewStart />
      {hasBranches && (
        <section className="overview-report" aria-label="Guest feedback overview">
          <div className="panel overview-filters">
            <div className="overview-filter-heading">
              <div className="overview-filter-title">
                <h2>Feedback snapshot</h2>
                <p>{appliedFilters.join(" · ")}</p>
              </div>
              <div className="overview-filter-actions">
                <button
                  type="button"
                  className="secondary overview-filter-toggle"
                  aria-expanded={expanded}
                  aria-controls={filterId}
                  onClick={() => setExpanded(!expanded)}
                >
                  <SlidersHorizontal size={15} aria-hidden="true" /> Filters
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="secondary overview-refresh"
                  aria-label="Refresh feedback"
                  title="Refresh feedback"
                  onClick={refresh}
                  disabled={!path || summary.loading}
                >
                  <RefreshCw size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="overview-filter-fields" id={filterId} data-expanded={expanded}>
              <label>
                Restaurant
                <select
                  value={selectedRestaurant?.id ?? ""}
                  onChange={(event) => {
                    setSelection({
                      ...selection,
                      restaurant: event.target.value,
                      branch: "",
                      table: "",
                    });
                  }}
                >
                  <option value="">All restaurants</option>
                  {overview.restaurants.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Branch
                <select
                  value={branch}
                  onChange={(event) => {
                    setSelection({ ...selection, branch: event.target.value, table: "" });
                  }}
                >
                  <option value="">All branches</option>
                  {locations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {selectedRestaurant
                        ? item.name
                        : `${names.get(item.restaurant_id ?? "") ?? ""} · ${item.name}`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                From
                <input
                  type="date"
                  max={to || undefined}
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </label>
              <label>
                To
                <input
                  type="date"
                  min={from || undefined}
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </label>
              <label>
                Rating
                <select
                  value={selection.rating}
                  onChange={(event) => setSelection({ ...selection, rating: event.target.value })}
                >
                  <option value="">All ratings</option>
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <option key={rating} value={rating}>
                      {rating} {rating === 1 ? "star" : "stars"}
                    </option>
                  ))}
                </select>
              </label>
              {branch && (
                <label>
                  Table
                  <select
                    value={table}
                    disabled={!tables.data}
                    onChange={(event) => setSelection({ ...selection, table: event.target.value })}
                  >
                    <option value="">All tables</option>
                    {tables.data?.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  {tables.error && (
                    <button type="button" className="secondary" onClick={tables.retry}>
                      Retry tables
                    </button>
                  )}
                </label>
              )}
            </div>
          </div>
          {!canReport ? (
            <p className="panel muted" role="status">
              Choose a valid date range to see feedback.
            </p>
          ) : summary.error ? (
            <div className="panel overview-state" role="alert">
              <p>{summary.error}</p>
              <button type="button" className="secondary" onClick={summary.retry}>
                Retry overview
              </button>
            </div>
          ) : summary.data ? (
            <OverviewPanel key={path} summary={summary.data} scope={scope} />
          ) : (
            <div className="panel overview-loading" aria-busy="true" aria-label="Loading overview">
              <span />
              <span />
              <span />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
