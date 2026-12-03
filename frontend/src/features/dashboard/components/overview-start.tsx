import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ChefHat, MessageSquare, Store, Table2 } from "lucide-react";

export function OverviewStart({
  hasBranches,
  owner,
  name,
}: {
  hasBranches: boolean;
  owner: boolean;
  name?: string;
}) {
  const firstName = name?.trim().split(/\s+/)[0];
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
          <h2>
            {hasBranches
              ? firstName
                ? `Welcome, ${firstName}.`
                : "Welcome to your workspace."
              : "Set up your first location"}
          </h2>
          <p>
            {hasBranches
              ? "Open the floor, follow kitchen tickets, or see what guests are saying across your branches."
              : owner
                ? "Add a restaurant, branch, and table to start taking orders and collecting feedback."
                : "Ask the owner to assign you to a branch."}
          </p>
          {!hasBranches && owner && (
            <Link className="overview-setup-link" href="/dashboard/restaurants">
              <Store size={18} aria-hidden="true" /> Set up a restaurant{" "}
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
