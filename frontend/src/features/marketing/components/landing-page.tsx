import Link from "next/link";
import {
  ArrowRight,
  ChefHat,
  ChevronDown,
  MessageSquareHeart,
  QrCode,
  ShieldCheck,
  Smartphone,
  Store,
} from "lucide-react";
import { Brand } from "@/components/brand/brand";
import { RevealSections } from "@/components/motion/reveal-sections";
import { TutorialInvite } from "@/features/tutorial/components/tutorial-invite";
import { Hero } from "./hero";
import { LandingPricing } from "./landing-pricing";
import { ProductDemo } from "./product-demo";
import { SectionNavigation } from "./section-navigation";
import "../styles/marketing.css";

const highlights = [
  { Icon: Smartphone, label: "No app or account for guests" },
  { Icon: ChefHat, label: "Live kitchen and order updates" },
  { Icon: ShieldCheck, label: "Access by role and branch" },
];

const features = [
  {
    Icon: QrCode,
    title: "Menus made for the table",
    text: "Guests scan, browse, and order from their phones. Update prices and availability by branch.",
  },
  {
    Icon: ChefHat,
    title: "A clear view of the kitchen",
    text: "Waiters and kitchen staff see which orders are new, preparing, ready, or served.",
  },
  {
    Icon: MessageSquareHeart,
    title: "Feedback you can act on",
    text: "Collect reviews after service, track waiter performance, and find recurring themes with saved AI reports.",
  },
  {
    Icon: Store,
    title: "Every location in one place",
    text: "Manage your menus, table QR codes, and staff across locations from one workspace.",
  },
];

const questions = [
  [
    "Do guests need an app or account?",
    "Guests scan a table QR code and use their phone browser to read the menu, order, or leave feedback.",
  ],
  [
    "Can I manage more than one location?",
    "Yes. Each plan lists how many restaurants, branches, and tables you can manage.",
  ],
  [
    "Do my existing feedback QR codes still work?",
    "Existing feedback links keep working. Print a menu QR code if you also want to offer browsing and ordering at the table.",
  ],
  [
    "Will a test checkout charge me?",
    "Test checkout lets you try paid plan activation without a real charge.",
  ],
  [
    "What happens when a paid plan expires?",
    "Paid access continues during a seven-day grace period. Free allowances apply afterward. You can still download a private workspace backup.",
  ],
];

export default function LandingPage() {
  return (
    <div className="marketing">
      <RevealSections />
      <a className="marketing-skip" href="#landing-content">
        Skip to content
      </a>
      <header className="marketing-header">
        <div className="marketing-container marketing-nav">
          <Brand />
          <SectionNavigation />
          <div className="marketing-nav-actions">
            <Link href="/login" className="marketing-sign-in">
              Sign in
            </Link>
            <Link className="marketing-button" href="/register">
              Get started <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main id="landing-content" tabIndex={-1}>
        <Hero />
        <div className="marketing-container">
          <ul className="marketing-highlights" aria-label="Spice Route at a glance">
            {highlights.map(({ Icon, label }) => (
              <li key={label}>
                <Icon size={19} aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
          <TutorialInvite />
        </div>

        <section
          className="marketing-container marketing-section marketing-features"
          id="features"
          aria-labelledby="features-title"
        >
          <div className="marketing-section-intro" data-reveal>
            <p className="marketing-kicker">Built for the whole shift</p>
            <h2 id="features-title">One workspace for the whole restaurant.</h2>
            <p>Connect the dining room, kitchen, and back office in the same service flow.</p>
          </div>
          <div className="marketing-feature-grid">
            {features.map(({ Icon, title, text }) => (
              <article className="marketing-feature" key={title} data-reveal>
                <span className="marketing-feature-icon">
                  <Icon size={23} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <ProductDemo />
        <LandingPricing />

        <section
          className="marketing-container marketing-section marketing-faq"
          aria-labelledby="faq-title"
        >
          <div className="marketing-section-intro" data-reveal>
            <p className="marketing-kicker">Before you get started</p>
            <h2 id="faq-title">Frequently asked questions</h2>
          </div>
          <div className="marketing-faq-list">
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <ChevronDown size={19} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <div className="marketing-container">
          <section
            className="marketing-final spice-banner"
            aria-labelledby="start-title"
            data-reveal
          >
            <div>
              <h2 id="start-title">Set up your first table.</h2>
              <p>Create a workspace and print a menu QR for your guests.</p>
            </div>
            <Link className="marketing-button" href="/register">
              Start for free <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </section>
        </div>
      </main>

      <footer className="marketing-container marketing-footer">
        <Brand />
        <nav aria-label="Footer navigation">
          <Link href="/login">Owner and manager sign-in</Link>
          <Link href="/waiter/login">Waiter sign-in</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </footer>
    </div>
  );
}
