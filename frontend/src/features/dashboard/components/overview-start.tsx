import { useEffect } from "react";
import { completeTutorialStep, useTutorialProgress } from "@/features/tutorial/progress";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowUpRight,
  ChefHat,
  MapPin,
  MessageSquare,
  QrCode,
  Store,
  Table2,
  Utensils,
} from "lucide-react";
import { useWorkspace, useWorkspaceQuery } from "../hooks/workspace-context";
import type { TableRow } from "../types";

export function OverviewStart() {
  const { branch, chooseBranch, overview, session } = useWorkspace();
  const owner = session?.role === "OWNER";
  const hasBranches = overview.branches.length > 0;
  const hasRestaurant = overview.restaurants.length > 0;
  const firstName = session?.name?.trim().split(/\s+/)[0];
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
            description: "Add a table. Your manager or waiter can then show guests its QR code.",
            href: "/dashboard/tables",
            label: "Open Tables & QR",
            Icon: QrCode,
          }
        : undefined;
  const LocationIcon = hasRestaurant ? MapPin : Store;
  const actions = [
    {
      href: "/dashboard/service",
      label: "Table service",
      detail: "Visits and guest requests",
      Icon: Table2,
    },
    {
      href: "/dashboard/kitchen",
      label: "Kitchen board",
      detail: "Live tickets and prep",
      Icon: ChefHat,
    },
    {
      href: "/dashboard/feedback",
      label: "Feedback",
      detail: "Guest ratings and comments",
      Icon: MessageSquare,
    },
  ];

  return (
    <>
      <section className="overview-start" data-motion="enter">
        <div className="overview-intro">
          <h1>
            {hasBranches
              ? firstName
                ? `Welcome, ${firstName}.`
                : "Welcome to your workspace."
              : owner
                ? hasRestaurant
                  ? "Set up your first branch."
                  : "Add your first restaurant."
                : "No branch assigned yet."}
          </h1>
          <p>
            {hasBranches
              ? "Open the floor, follow kitchen tickets, or see what guests are saying across your branches."
              : owner
                ? hasRestaurant
                  ? "A branch is where your team runs service. Add one to set up its menu and table QR codes."
                  : "Start with your restaurant’s name. You’ll add a branch, menu, and table QR next."
                : "Ask the owner to assign you to a branch."}
          </p>
          {!hasBranches && owner && (
            <Link className="overview-setup-link" href="/dashboard/restaurants">
              <LocationIcon size={18} aria-hidden="true" />{" "}
              {hasRestaurant ? "Add a branch" : "Add a restaurant"}{" "}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
        <div className="overview-image" aria-hidden="true">
          <Image
            src="/images/dining-room-overview.webp"
            alt=""
            fill
            loading="eager"
            sizes="(max-width: 740px) 100vw, 55vw"
            unoptimized
          />
        </div>
      </section>
      {setupBranch && nextStep && (
        <section className="overview-next" aria-labelledby="overview-next-title">
          <span className="overview-shortcut-icon">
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
      {hasBranches && (
        <nav className="overview-shortcuts" aria-label="Service shortcuts">
          {actions.map(({ href, label, detail, Icon }) => (
            <Link key={href} href={href} data-motion="enter">
              <span className="overview-shortcut-icon">
                <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span>
                <strong>{label}</strong>
                <small>{detail}</small>
              </span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
