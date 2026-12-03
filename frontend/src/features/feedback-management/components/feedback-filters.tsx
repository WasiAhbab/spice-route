"use client";
import { useEffect, useState } from "react";
import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import type { Overview, Row } from "@/features/dashboard/types";
import { statuses } from "../types";
export type Filters = {
  restaurant: string;
  branch: string;
  from: string;
  to: string;
  rating: string;
  table: string;
  status: string;
  search: string;
};
export const blankFilters: Filters = {
  restaurant: "",
  branch: "",
  from: "",
  to: "",
  rating: "",
  table: "",
  status: "",
  search: "",
};
export function FeedbackFilters({
  value,
  onChange,
  overview,
  tables,
}: {
  value: Filters;
  onChange: (value: Filters) => void;
  overview: Overview;
  tables: Row[];
}) {
  const [draft, setDraft] = useState(value.search);
  useEffect(() => setDraft(value.search), [value.search]);
  const set = (key: keyof Filters, next: string) => {
    onChange({
      ...value,
      [key]: next,
      ...(key === "restaurant" ? { branch: "", table: "" } : key === "branch" ? { table: "" } : {}),
    });
  };
  return (
    <section className="panel feedback-filters" aria-labelledby="feedback-filter-title">
      <div className="feedback-filter-heading">
        <SlidersHorizontal size={20} aria-hidden="true" />
        <h2 id="feedback-filter-title">Filter responses</h2>
      </div>
      <form
        className="feedback-search"
        onSubmit={(e) => {
          e.preventDefault();
          set("search", draft.trim());
        }}
      >
        <label>
          Search
          <input
            type="search"
            maxLength={120}
            value={draft}
            placeholder="Comment, name, or phone"
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <button className="secondary" type="submit">
          <Search size={17} aria-hidden="true" /> Search
        </button>
      </form>
      <div className="feedback-filter-grid">
        <label>
          Restaurant
          <select value={value.restaurant} onChange={(e) => set("restaurant", e.target.value)}>
            <option value="">All restaurants</option>
            {overview.restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Branch
          <select value={value.branch} onChange={(e) => set("branch", e.target.value)}>
            <option value="">All branches</option>
            {overview.branches
              .filter((b) => !value.restaurant || b.restaurant_id === value.restaurant)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Table
          <select
            value={value.table}
            disabled={!value.branch}
            onChange={(e) => set("table", e.target.value)}
          >
            <option value="">All tables</option>
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Review status
          <select value={value.status} onChange={(e) => set("status", e.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input type="date" value={value.from} onChange={(e) => set("from", e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={value.to} onChange={(e) => set("to", e.target.value)} />
        </label>
        <label>
          Rating
          <select value={value.rating} onChange={(e) => set("rating", e.target.value)}>
            <option value="">All ratings</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} star{n === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setDraft("");
            onChange(blankFilters);
          }}
        >
          <RotateCcw size={15} aria-hidden="true" /> Reset filters
        </button>
      </div>
      <small className="feedback-filter-scope">
        {!value.from && !value.to ? "Showing all-time feedback" : "Showing a custom date range"}
      </small>
    </section>
  );
}
