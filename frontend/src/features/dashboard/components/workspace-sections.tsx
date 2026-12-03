"use client";
import { useWorkspace, useWorkspaceQuery } from "../hooks/workspace-context";
import { ScopeSelector } from "./scope-selector";
import { RestaurantPanel } from "./restaurant-panel";
import { TablePanel } from "./table-panel";
import { ManagerPanel } from "./manager-panel";
import { SettingsPanel } from "./settings-panel";
import { useRouter } from "next/navigation";
import type { Overview, Row, TableRow } from "../types";
import type { Subscription } from "@/features/billing/types";
import { ApiError, request } from "@/lib/api";

export function RestaurantSection() {
  const w = useWorkspace();
  const owner = w.session?.role === "OWNER";
  const directory = useWorkspaceQuery<Overview>(owner ? "/manage/directory" : null);
  const subscription = useWorkspaceQuery<Subscription>(owner ? "/manage/subscription" : null);
  if (directory.error) {
    return (
      <div className="overview-state panel" role="alert">
        <p>{directory.error}</p>
        <button type="button" className="secondary" onClick={directory.retry}>
          Retry directory
        </button>
      </div>
    );
  }
  if (owner && !directory.data) {
    return <p role="status">Loading restaurants…</p>;
  }
  return (
    <RestaurantPanel
      overview={directory.data ?? w.overview}
      restaurant={w.restaurant}
      owner={owner}
      capacity={subscription.data}
      busy={w.busy}
      add={w.add}
      refresh={w.refresh}
      onOpenBranch={w.chooseBranch}
    />
  );
}
export function TableSection() {
  const w = useWorkspace();
  const query = useWorkspaceQuery<TableRow[]>(w.branch ? `/manage/tables/${w.branch}` : null);
  const capacity = useWorkspaceQuery<Subscription>(
    w.session?.role === "OWNER" ? "/manage/subscription" : null,
  );
  const subscription = capacity.data;
  const branch = w.overview.branches.find((item) => item.id === w.branch);
  const restaurant = w.overview.restaurants.find((item) => item.id === branch?.restaurant_id);

  function refreshTables() {
    query.retry();
    capacity.retry();
  }

  async function createTable(label: string) {
    try {
      const { id } = await request<{ id: string }>("/manage/tables", undefined, "POST", {
        branchId: w.branch,
        name: label,
      });
      refreshTables();
      return { id, label, active: true };
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) w.fail(failure);
      if (failure instanceof ApiError && [402, 409].includes(failure.status)) refreshTables();
      throw failure;
    }
  }

  return (
    <>
      <ScopeSelector />
      <TablePanel
        key={w.branch}
        tables={query.data ?? []}
        branch={w.branch}
        branchName={branch?.name}
        restaurantName={restaurant?.name}
        capacity={
          subscription?.tablesUsed === undefined
            ? undefined
            : {
                used: subscription.tablesUsed,
                limit: subscription.tableLimit,
              }
        }
        busy={w.busy || (!!w.branch && query.loading && !query.data)}
        loading={!!w.branch && query.loading && !query.data}
        error={query.error}
        create={createTable}
        refresh={refreshTables}
      />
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
