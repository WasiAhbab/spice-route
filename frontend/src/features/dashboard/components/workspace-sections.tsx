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
import { MapPin, UsersRound } from "lucide-react";
import { WorkspaceIntro } from "./workspace-intro";

export function RestaurantSection() {
  const w = useWorkspace();
  const owner = w.session?.role === "OWNER";
  const directory = useWorkspaceQuery<Overview>(owner ? "/manage/directory" : null, true);
  const subscription = useWorkspaceQuery<Subscription>(owner ? "/manage/subscription" : null);
  return (
    <RestaurantPanel
      overview={directory.data ?? w.overview}
      restaurant={w.restaurant}
      owner={owner}
      loading={owner && !directory.data && directory.loading}
      error={directory.error}
      retry={directory.retry}
      capacity={subscription.data}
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
        canShowQr={w.session?.role === "MANAGER"}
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
  const owner = w.session?.role === "OWNER";
  const branch = w.overview.branches.find((item) => item.id === w.branch);
  const query = useWorkspaceQuery<Row[]>(
    owner && branch ? `/manage/managers/${branch.id}` : null,
    true,
  );
  if (!owner) return <p>Owner access required.</p>;
  return (
    <div className="workspace-management">
      <WorkspaceIntro
        title="Branch leadership"
        description="Create manager accounts and choose which locations each person can access."
        icon={UsersRound}
        tone="garden"
      />
      <section className="panel workspace-card manager-scope" aria-labelledby="manager-scope-title">
        <div className="workspace-card-heading">
          <h2 id="manager-scope-title">
            <MapPin size={19} aria-hidden="true" /> Choose a location
          </h2>
        </div>
        <ScopeSelector />
      </section>
      {!branch ? (
        <div className="panel workspace-empty" role="status">
          <strong>Choose an active branch</strong>
          <p>Manager accounts are created for an individual branch.</p>
        </div>
      ) : query.error ? (
        <div className="panel workspace-empty" role="alert">
          <p>{query.error}</p>
          <button type="button" className="secondary" onClick={query.retry}>
            Retry managers
          </button>
        </div>
      ) : !query.data ? (
        <p className="panel workspace-empty" role="status">
          Loading managers…
        </p>
      ) : (
        <ManagerPanel
          key={branch.id}
          managers={query.data}
          locations={w.overview}
          branch={branch}
          refresh={w.refresh}
        />
      )}
    </div>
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
