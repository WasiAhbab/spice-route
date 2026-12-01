import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ChefHat, MessageSquare, QrCode, Store } from "lucide-react";

export function OverviewStart({ hasBranches, owner }: { hasBranches: boolean; owner: boolean }) {
  const actions = hasBranches
    ? [
        { href: "/dashboard/kitchen", label: "Kitchen board", Icon: ChefHat },
        { href: "/dashboard/feedback", label: "Feedback", Icon: MessageSquare },
        { href: "/dashboard/tables", label: "Tables & QR", Icon: QrCode },
      ]
    : owner
      ? [{ href: "/dashboard/restaurants", label: "Set up a restaurant", Icon: Store }]
      : [];

  return (
    <section className="overview-start">
      <div className="overview-intro">
        <h2>{hasBranches ? "Guest experience" : "Set up your first location"}</h2>
        {!hasBranches && (
          <p>
            {owner
              ? "Add a branch and table to start taking orders and collecting feedback."
              : "Ask the owner to assign you to a branch."}
          </p>
        )}
        {actions.length > 0 && (
          <nav className="overview-shortcuts" aria-label="Service shortcuts">
            {actions.map(({ href, label, Icon }) => (
              <Link key={href} href={href}>
                <Icon size={17} aria-hidden="true" />
                {label}
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            ))}
          </nav>
        )}
      </div>
      <div className="overview-image">
        <Image
          src="/images/dining-room-overview.webp"
          alt=""
          fill
          sizes="(max-width: 740px) 100vw, 40vw"
        />
      </div>
    </section>
  );
}
