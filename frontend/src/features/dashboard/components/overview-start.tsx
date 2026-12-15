import { useEffect } from "react";
import { completeTutorialStep, useTutorialProgress } from "@/features/tutorial/progress";
import Link from "next/link";
import { ArrowUpRight, LayoutDashboard, MapPin, QrCode, Store, Utensils } from "lucide-react";
import { WorkspaceIntro } from "./workspace-intro";
import { useWorkspace, useWorkspaceQuery } from "../hooks/workspace-context";
import type { TableRow } from "../types";

export function OverviewStart() {
  const { branch, chooseBranch, overview, session } = useWorkspace();
  const owner = session?.role === "OWNER";
  const hasBranches = overview.branches.length > 0;
  const hasRestaurant = overview.restaurants.length > 0;
  const setupBranch = owner
    ? (overview.branches.find((location) => location.id === branch) ?? overview.branches[0])
    : undefined;
  const menu = useWorkspaceQuery<Array<{ available: boolean }>>(
    setupBranch ? `/menu/branches/${setupBranch.id}` : null,
  );
  const tables = useWorkspaceQuery<TableRow[]>(
    setupBranch ? `/manage/tables/${setupBranch.id}` : null,
  );
  const firstMenuItem = menu.data?.some((item) => item.available);
  const firstTable = tables.data?.some((table) => table.active);
  const { accountId, enabled } = useTutorialProgress();

  useEffect(() => {
    if (!owner || !enabled || !accountId || accountId !== session?.id) return;

    if (firstMenuItem) completeTutorialStep("verified", "menu");
    if (firstTable) completeTutorialStep("verified", "table");
  }, [owner, enabled, accountId, session?.id, firstMenuItem, firstTable]);

  const nextStep =
    firstMenuItem === false
      ? {
          title: "Put a dish on your menu",
          description: "Add your first item and make sure it’s in stock at this branch.",
          href: "/dashboard/menu",
          label: "Open menu",
          Icon: Utensils,
        }
      : firstMenuItem === true && firstTable === false
        ? {
            title: "Set up a table",
            description: "Add a table, then print its QR sign.",
            href: "/dashboard/tables",
            label: "Open Tables & QR",
            Icon: QrCode,
          }
        : undefined;
  const setupTitle = hasRestaurant ? "Set up your first branch" : "Add your first restaurant";
  const setupDescription = hasRestaurant
    ? "Add a branch to set up its menu and table QR signs."
    : "Start with your restaurant’s name.";
  const LocationIcon = hasRestaurant ? MapPin : Store;

  return (
    <>
      {hasBranches ? (
        <WorkspaceIntro heading="h1" title="Overview" icon={LayoutDashboard} tone="clay" />
      ) : (
        <WorkspaceIntro
          heading="h1"
          title={owner ? setupTitle : "No branch assigned yet"}
          description={owner ? setupDescription : "Ask the owner to assign you to a branch."}
          icon={LocationIcon}
          tone="garden"
        >
          {owner && (
            <Link className="overview-setup-link" href="/dashboard/restaurants">
              {hasRestaurant ? "Add a branch" : "Add a restaurant"}{" "}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
        </WorkspaceIntro>
      )}
      {setupBranch && nextStep && (
        <section className="overview-next" aria-labelledby="overview-next-title">
          <span className="overview-next-icon">
            <nextStep.Icon size={21} aria-hidden="true" />
          </span>
          <div>
            <p className="overview-next-location">{setupBranch.name}</p>
            <h2 id="overview-next-title">{nextStep.title}</h2>
            <p>{nextStep.description}</p>
          </div>
          <Link
            href={nextStep.href}
            className="overview-next-link"
            onClick={() => chooseBranch(setupBranch.id)}
          >
            {nextStep.label} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </section>
      )}
    </>
  );
}
