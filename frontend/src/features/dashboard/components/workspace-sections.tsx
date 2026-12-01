"use client";
import { useWorkspace, useWorkspaceQuery } from "../hooks/workspace-context";
import { ScopeSelector } from "./scope-selector";
import { RestaurantPanel } from "./restaurant-panel";
import { TablePanel } from "./table-panel";
import { ManagerPanel } from "./manager-panel";
import { SettingsPanel } from "./settings-panel";
import { useRouter } from "next/navigation";
import type { Row } from "../types";
import type { Subscription } from "@/features/billing/types";
import { CapacityNote } from "@/features/billing/components/workspace-capacity";

export function RestaurantSection() {
  const w = useWorkspace();
  const owner = w.session?.role === "OWNER";
  const subscription = useWorkspaceQuery<Subscription>(owner ? "/manage/subscription" : null);
  return (
    <RestaurantPanel
      overview={owner ? w.directory : w.overview}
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
  const query = useWorkspaceQuery<Row[]>(w.branch ? `/manage/tables/${w.branch}` : null);
  const { data: subscription } = useWorkspaceQuery<Subscription>(
    w.session?.role === "OWNER" ? "/manage/subscription" : null,
  );
  return (
    <>
      <ScopeSelector />
      {subscription?.tablesUsed !== undefined && (
        <CapacityNote
          label="Tables across the workspace"
          used={subscription.tablesUsed}
          limit={subscription.tableLimit}
        />
      )}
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
          limitReached={
            subscription?.tablesUsed !== undefined &&
            subscription.tablesUsed >= subscription.tableLimit
          }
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
