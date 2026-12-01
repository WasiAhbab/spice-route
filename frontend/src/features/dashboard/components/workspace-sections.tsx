"use client";
import { useWorkspace, useWorkspaceQuery } from "../hooks/workspace-context";
import { useDateRange } from "../hooks/date-range";
import { ScopeSelector } from "./scope-selector";
import { DateRange } from "./date-range";
import { OverviewStart } from "./overview-start";
import { OverviewPanel } from "./overview-panel";
import { RestaurantPanel } from "./restaurant-panel";
import { TablePanel } from "./table-panel";
import { ManagerPanel } from "./manager-panel";
import { SettingsPanel } from "./settings-panel";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Row } from "../types";

export function OverviewSection() {
  const { branch, overview, session } = useWorkspace();
  const dates = useDateRange();
  const { from, to } = dates;
  const [rating, setRating] = useState("");
  const [tableSelection, setTableSelection] = useState<{ branch: string; id: string } | null>(null);
  const table = tableSelection?.branch === branch ? tableSelection.id : "";
  const tables = useWorkspaceQuery<Row[]>(branch ? `/manage/tables/${branch}` : null);
  const valid = !!(branch && from && to && from <= to);
  const rows = useWorkspaceQuery<Row[]>(
    valid
      ? `/analytics/feedback?${new URLSearchParams({ branch, from, to, ...(rating ? { rating } : {}), ...(table ? { table } : {}) })}`
      : null,
  );
  const compare = useWorkspaceQuery<Row[]>("/analytics/comparison");
  const start = (
    <OverviewStart hasBranches={overview.branches.length > 0} owner={session?.role === "OWNER"} />
  );
  if (!overview.branches.length) return start;
  return (
    <>
      {start}
      <ScopeSelector />
      <DateRange {...dates} />
      <div className="filters">
        <label>
          Rating
          <select value={rating} onChange={(e) => setRating(e.target.value)}>
            <option value="">All ratings</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} stars
              </option>
            ))}
          </select>
        </label>
        <label>
          Table
          <select value={table} onChange={(e) => setTableSelection({ branch, id: e.target.value })}>
            <option value="">All tables</option>
            {tables.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rows.loading && !rows.data ? (
        <p>Loading overview…</p>
      ) : rows.error ? (
        <button onClick={rows.retry}>Retry overview</button>
      ) : (
        <OverviewPanel feedback={rows.data || []} compare={compare.data || []} />
      )}
    </>
  );
}
export function RestaurantSection() {
  const w = useWorkspace();
  return (
    <RestaurantPanel
      overview={w.session?.role === "OWNER" ? w.directory : w.overview}
      restaurant={w.restaurant}
      owner={w.session?.role === "OWNER"}
      busy={w.busy}
      add={w.add}
      refresh={w.refresh}
      onOpenBranch={w.chooseBranch}
    />
  );
}
export function TableSection() {
  const w = useWorkspace();
  const query = useWorkspaceQuery<Row[]>(w.branch ? `/manage/tables/${w.branch}` : null);
  return (
    <>
      <ScopeSelector />
      {query.loading && !query.data ? (
        <p>Loading tables…</p>
      ) : query.error ? (
        <button onClick={query.retry}>Retry tables</button>
      ) : (
        <TablePanel
          tables={query.data || []}
          branch={w.branch}
          token="authenticated"
          busy={w.busy}
          add={w.add}
          action={w.action}
          refresh={w.refresh}
        />
      )}
    </>
  );
}
export function ManagerSection() {
  const w = useWorkspace();
  const query = useWorkspaceQuery<Row[]>(
    w.branch && w.session?.role === "OWNER" ? `/manage/managers/${w.branch}` : null,
  );
  if (w.session?.role !== "OWNER") return <p>Owner access required.</p>;
  return (
    <>
      <ScopeSelector />
      {query.loading && !query.data ? (
        <p>Loading managers…</p>
      ) : query.error ? (
        <button onClick={query.retry}>Retry managers</button>
      ) : (
        <ManagerPanel
          managers={query.data || []}
          branches={w.overview.branches}
          branch={w.branch}
          busy={w.busy}
          add={w.add}
          refresh={w.refresh}
        />
      )}
    </>
  );
}
export function SettingsSection() {
  const w = useWorkspace();
  const router = useRouter();
  if (!w.session) return null;
  return (
    <SettingsPanel
      session={w.session}
      onProfile={(s) => {
        w.setSession(s);
        w.toast("Profile saved");
      }}
      onSignedOut={() => router.replace("/login")}
    />
  );
}
