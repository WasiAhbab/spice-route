import Image from "next/image";
import localFont from "next/font/local";
import Link from "next/link";
import { ArrowDown, ArrowRight, Check } from "lucide-react";

import { TutorialInviteLink } from "@/features/tutorial/components/tutorial-invite";

const headlineItalic = localFont({
  src: "../../../app/fonts/fraunces-italic.woff2",
  style: "italic",
  weight: "400 600",
  display: "swap",
});

export function Hero() {
  return (
    <section className="marketing-container marketing-hero" aria-labelledby="marketing-title">
      <div className="marketing-hero-copy">
        <p className="marketing-kicker">QR ordering and restaurant service</p>
        <h1 id="marketing-title">
          <span>From first order</span>{" "}
          <em className={headlineItalic.className}>to the last table.</em>
        </h1>
        <p className="marketing-lead">
          Guests scan to order. Your kitchen and waiters work from the same ticket. After service,
          review what sold, what ran late, and what guests said.
        </p>
        <div className="marketing-actions">
          <Link className="marketing-button" href="/register">
            Start for free <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <a className="marketing-outline" href="#demo">
            Try a demo shift <ArrowDown size={16} aria-hidden="true" />
          </a>
        </div>
        <div className="quest-hero-links">
          <p className="marketing-hero-note">
            <Check size={15} aria-hidden="true" /> No card required
          </p>
          <TutorialInviteLink />
        </div>
      </div>
      <div className="marketing-hero-visual">
        <div className="marketing-hero-image">
          <Image
            src="/images/restaurant-service-hero.webp"
            alt="A server setting a plate of biryani on a restaurant table"
            fill
            priority
            sizes="(max-width: 759px) 95vw, (max-width: 1279px) 54vw, 695px"
          />
        </div>
      </div>
    </section>
  );
}
