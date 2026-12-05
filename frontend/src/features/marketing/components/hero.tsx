import Image from "next/image";
import localFont from "next/font/local";
import Link from "next/link";
import { ArrowDown, ArrowRight, Check, ConciergeBell } from "lucide-react";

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
        <p className="marketing-kicker">For restaurants and their teams</p>
        <h1 id="marketing-title">
          <span>Good service</span> <span>starts at</span>{" "}
          <em className={headlineItalic.className}>the table.</em>
        </h1>
        <p className="marketing-lead">
          QR menus, live kitchen tickets, and guest feedback in one workspace. Give your team a
          clear view from the first order to the last table.
        </p>
        <div className="marketing-actions">
          <Link className="marketing-button" href="/register">
            Start for free <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <a className="marketing-outline" href="#demo">
            Try the guest demo <ArrowDown size={16} aria-hidden="true" />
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
        <aside className="marketing-photo-note" aria-label="Sample kitchen ticket">
          <span className="marketing-photo-icon">
            <ConciergeBell size={23} aria-hidden="true" />
          </span>
          <div>
            <span>Sample ticket · Table 04</span>
            <strong>Ready to serve</strong>
          </div>
          <Check className="marketing-photo-check" size={17} aria-hidden="true" />
        </aside>
      </div>
    </section>
  );
}
