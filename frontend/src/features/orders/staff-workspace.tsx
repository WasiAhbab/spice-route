"use client";

import { useState } from "react";
import {
  BarChart3,
  ClipboardCheck,
  ConciergeBell,
  MessageSquare,
  RefreshCw,
  Search,
  UserRoundPlus,
  UsersRound,
} from "lucide-react";
import { request } from "@/lib/api";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { ScopeSelector } from "@/features/dashboard/components/scope-selector";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { WaiterScorecard, type WaiterPerformance } from "./components/waiter-scorecard";
import "./styles/staff-performance.css";

const number = new Intl.NumberFormat("en");
type Sort = "name" | "deliveries" | "reviews" | "rating";

export function StaffWorkspace() {
  const { session, overview, branch, toast, invalidate } = useWorkspace();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const branchName = overview.branches.find((row) => row.id === branch)?.name;
  const owner = session?.role === "OWNER";
  const invalidRange = Boolean(from && to && from > to);
  const filters = new URLSearchParams();
  if (from) filters.set("from", from);
  if (to) filters.set("to", to);
  const performance = useWorkspaceQuery<WaiterPerformance[]>(
    owner && branch && !invalidRange
      ? `/staff/branches/${branch}/performance${filters.size ? `?${filters}` : ""}`
      : null,
  );
  const rows = performance.data;
  const query = search.trim().toLowerCase();
  const visible = rows?.filter((row) => `${row.name} ${row.email}`.toLowerCase().includes(query));
  visible?.sort((a, b) => {
    const byName = a.name.localeCompare(b.name);
    if (sort === "deliveries") return b.delivered_orders - a.delivered_orders || byName;
    if (sort === "reviews") return b.reviews_received - a.reviews_received || byName;
    if (sort === "rating") return (b.average_rating ?? -1) - (a.average_rating ?? -1) || byName;
    return byName;
  });

  function addWaiter() {
    if (!branch) return;
    setDialog({
      title: "Add a waiter",
      description: `Create a sign-in for ${branchName ?? "this branch"}. Share the temporary password privately.`,
      submitLabel: "Create account",
      fields: (
        <>
          <label>
            Full name
            <input name="name" required maxLength={120} />
          </label>
          <label>
            Email address
            <input name="email" type="email" required maxLength={254} />
          </label>
          <label>
            Temporary password
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
        </>
      ),
      submit: async (data) => {
        await request("/staff", undefined, "POST", {
          ...Object.fromEntries(data),
          branchId: branch,
        });
        invalidate();
        toast("Waiter account created.");
      },
    });
  }

  function changeStatus(waiter: WaiterPerformance) {
    setDialog({
      title: waiter.active ? "Deactivate waiter account?" : "Reactivate waiter account?",
      description: waiter.active
        ? `${waiter.name} will be signed out and lose access to the waiter workspace. Their performance history remains visible.`
        : `${waiter.name} will be able to sign in to the waiter workspace again.`,
      submitLabel: waiter.active ? "Deactivate" : "Reactivate",
      destructive: waiter.active,
      submit: async () => {
        await request(`/staff/${waiter.id}/active`, undefined, "PATCH", { active: !waiter.active });
        invalidate();
        toast(waiter.active ? "Waiter account deactivated." : "Waiter account reactivated.");
      },
    });
  }

  if (session && !owner) {
    return (
      <p className="staff-panel staff-empty">
        Waiter performance is available to restaurant owners.
      </p>
    );
  }

  const totals = [
    { label: "Orders delivered", key: "delivered_orders", Icon: ConciergeBell },
    { label: "Reviews received", key: "reviews_received", Icon: MessageSquare },
    { label: "Reviews started or resolved", key: "reviews_reviewed", Icon: ClipboardCheck },
  ] as const;

  return (
    <section className="staff-performance" aria-labelledby="staff-performance-title">
      <header className="staff-performance-hero">
        <div className="staff-performance-intro">
          <span className="staff-performance-symbol">
            <BarChart3 size={24} aria-hidden="true" />
          </span>
          <div>
            <h2 id="staff-performance-title">Waiter performance</h2>
            <p>
              See how each waiter is doing, from the orders they serve to the feedback guests leave.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-tutorial="staff"
          onClick={addWaiter}
          disabled={!branch || !owner}
        >
          <UserRoundPlus size={18} aria-hidden="true" /> Add waiter
        </button>
      </header>

      <section className="staff-panel staff-performance-scope" aria-label="Performance filters">
        <ScopeSelector />
        <div className="staff-period">
          <label>
            From
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label>
            Through
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
        </div>
        <div className="staff-scope-note">
          <p>
            Dates use Bangladesh time. Orders count on the day they were served, and reviews on the
            day they were sent.
          </p>
          <button
            type="button"
            className="secondary"
            onClick={performance.retry}
            disabled={!branch || invalidRange || performance.loading}
          >
            <RefreshCw size={15} aria-hidden="true" />{" "}
            {performance.loading && rows ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        {invalidRange && (
          <p className="staff-inline-error" role="alert">
            The start date must be on or before the end date.
          </p>
        )}
      </section>

      {branch && performance.loading && !rows && (
        <p className="staff-panel staff-empty" role="status">
          Loading waiter performance…
        </p>
      )}
      {!branch && (
        <p className="staff-panel staff-empty">
          Choose a restaurant and branch to see waiter performance.
        </p>
      )}
      {performance.error && (
        <div className="staff-panel staff-state-error" role="alert">
          <p>{performance.error}</p>
          <button type="button" className="secondary" onClick={performance.retry}>
            Try again
          </button>
        </div>
      )}
      {rows && (
        <>
          <dl className="staff-overview">
            {totals.map(({ label, key, Icon }) => (
              <div className="staff-total" key={key}>
                <span className="staff-total-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <dt>{label}</dt>
                  <dd>{number.format(rows.reduce((sum, row) => sum + row[key], 0))}</dd>
                </div>
              </div>
            ))}
          </dl>
          <details className="staff-measurement">
            <summary>How performance is measured</summary>
            <p>
              A delivery counts for the waiter recorded when the order is served. If a manager
              closes the ticket, the assigned waiter gets credit. Reviews follow the waiter shown on
              the guest’s form, and the average uses ratings guests gave that waiter directly. A
              review is counted as started or resolved once its status moves beyond New.
            </p>
          </details>
          <section className="staff-team" aria-labelledby="staff-team-title">
            <header className="staff-team-header">
              <div>
                <h2 id="staff-team-title">Waiter scorecards</h2>
                <p>
                  {branchName} · {number.format(rows.length)}{" "}
                  {rows.length === 1 ? "waiter" : "waiters"}
                </p>
              </div>
              {rows.length > 0 && (
                <div className="staff-team-controls">
                  <label>
                    <span className="sr-only">Search waiters</span>
                    <Search size={18} aria-hidden="true" />
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search waiters"
                    />
                  </label>
                  <select
                    aria-label="Sort waiters"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as Sort)}
                  >
                    <option value="name">Name A–Z</option>
                    <option value="deliveries">Most deliveries</option>
                    <option value="reviews">Most reviews</option>
                    <option value="rating">Highest guest rating</option>
                  </select>
                </div>
              )}
            </header>
            {visible?.length ? (
              <div className="staff-scorecard-grid">
                {visible.map((waiter) => (
                  <WaiterScorecard
                    key={waiter.id}
                    waiter={waiter}
                    changeStatus={() => changeStatus(waiter)}
                  />
                ))}
              </div>
            ) : (
              <div className="staff-panel staff-empty">
                <UsersRound size={25} aria-hidden="true" />
                <h3>{rows.length ? "No matching waiters" : "No waiters at this branch yet"}</h3>
                <p>
                  {rows.length
                    ? "Try a different name or email address."
                    : "Add a waiter account to start recording service activity."}
                </p>
                {rows.length > 0 && (
                  <button type="button" className="secondary" onClick={() => setSearch("")}>
                    Clear search
                  </button>
                )}
              </div>
            )}
          </section>
          <p className="staff-sign-in">
            Team members can use the <a href="/waiter/login">waiter sign-in</a>.
          </p>
        </>
      )}
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(null)} />}
    </section>
  );
}
