import Link from "next/link";
import { ArrowUpRight, ChefHat, MessageSquare, QrCode, Store } from "lucide-react";

export function OverviewStart({ hasBranches, owner }: { hasBranches: boolean; owner: boolean }) {
  const actions = hasBranches
    ? [
        { href: "/dashboard/kitchen", label: "Kitchen board", Icon: ChefHat },
        { href: "/dashboard/feedback", label: "Guest feedback", Icon: MessageSquare },
        { href: "/dashboard/tables", label: "Tables & QR", Icon: QrCode },
      ]
    : owner
      ? [{ href: "/dashboard/restaurants", label: "Set up a restaurant", Icon: Store }]
      : [];

  return (
    <section className="overview-start">
      <div>
        <h2>{hasBranches ? "Service shortcuts" : "Set up your first location"}</h2>
        <p>
          {hasBranches
            ? "Jump to the tools you use during a shift."
            : owner
              ? "Add a branch and table to start taking orders and collecting feedback."
              : "Ask the owner to assign you to a branch."}
        </p>
      </div>
      {actions.length > 0 && (
        <div className="overview-shortcuts">
          {actions.map(({ href, label, Icon }) => (
            <Link key={href} href={href}>
              <Icon size={18} aria-hidden="true" />
              {label}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
