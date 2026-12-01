import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, UtensilsCrossed } from "lucide-react";

export function Hero() {
  return (
    <section className="marketing-hero">
      <div className="marketing-hero-copy">
        <p className="marketing-kicker">Restaurant operations, in one place</p>
        <h1>
          Better service.
          <br />
          <em>Happier tables.</em>
        </h1>
        <p className="marketing-lead">
          Take orders, keep the kitchen in sync, and learn what guests loved. Give your team one
          place to run the floor.
        </p>
        <div className="marketing-actions">
          <Link className="marketing-button" href="/register">
            Create a free workspace <ArrowUpRight size={18} />
          </Link>
          <a className="marketing-outline" href="#demo">
            Try the guest demo <ArrowDown size={16} />
          </a>
        </div>
        <small>No card required. Guests order and leave feedback from their phones.</small>
      </div>
      <div className="marketing-hero-image">
        <Image
          src="/images/dinner-service.webp"
          alt="A restaurant host checking an order during evening service"
          fill
          priority
          sizes="(max-width: 780px) 100vw, 52vw"
        />
        <div className="marketing-photo-note">
          <UtensilsCrossed size={20} aria-hidden="true" />
          <span>
            <strong>At the table</strong>
            <small>Menus, orders, and guest feedback</small>
          </span>
        </div>
      </div>
    </section>
  );
}
