import Link from "next/link";
import { RevealSections } from "@/components/motion/reveal-sections";
import { ArrowUpRight, ChefHat, MessageSquareHeart, QrCode, Store } from "lucide-react";
import { Brand } from "@/components/brand/brand";
import { PlanCards } from "@/features/billing/components/plan-cards";
import { Hero } from "./hero";
import { ProductDemo } from "./product-demo";
import "../styles/marketing.css";

const features = [
  {
    Icon: QrCode,
    title: "From table scan to order",
    text: "Give each table a QR menu guests can browse and order from. Update prices and availability by branch.",
  },
  {
    Icon: ChefHat,
    title: "Keep service moving",
    text: "Waiters take orders from their phones. Kitchen tickets show what’s new, in progress, and ready to serve.",
  },
  {
    Icon: MessageSquareHeart,
    title: "Learn from each visit",
    text: "Collect feedback after an order and use saved AI reports to find recurring themes in guest comments.",
  },
  {
    Icon: Store,
    title: "Run every location together",
    text: "Manage branches, staff accounts, and QR codes from one workspace with access scoped to each role.",
  },
];

const questions = [
  [
    "Do guests need an app or account?",
    "No. Guests scan a table QR code and use their phone browser to browse, order, and share feedback.",
  ],
  [
    "Can I manage more than one location?",
    "Yes. Restaurant, branch, and table allowances are listed with each plan.",
  ],
  [
    "Do my existing feedback QR codes still work?",
    "Yes. Existing feedback links keep working. Print the new menu QR to offer browsing and ordering at the table.",
  ],
  [
    "Will a sandbox checkout charge me?",
    "No. Sandbox checkout demonstrates paid plan activation without a real charge.",
  ],
  [
    "What happens when a paid plan expires?",
    "Paid access continues during a seven-day grace period. Free allowances then apply. You can still export a private workspace backup.",
  ],
];

export default function LandingPage() {
  return (
    <main className="marketing">
      <RevealSections />
      <header className="marketing-nav">
        <Brand />
        <nav className="marketing-nav-links" aria-label="Public navigation">
          <a href="#features">Features</a>
          <a href="#demo">Guest demo</a>
          <a href="#pricing">Pricing</a>
        </nav>
        <div className="marketing-nav-actions">
          <Link href="/login">Sign in</Link>
          <Link className="marketing-button" href="/register">
            Get started <ArrowUpRight size={16} />
          </Link>
        </div>
      </header>
      <Hero />
      <section
        className="marketing-features marketing-section"
        id="features"
        aria-labelledby="features-title"
      >
        <div className="marketing-section-intro">
          <p className="marketing-kicker">Tools for the whole shift</p>
          <h2 id="features-title">From the first order to the last check.</h2>
        </div>
        <div className="marketing-feature-grid">
          {features.map(({ Icon, title, text }) => (
            <article key={title} data-reveal>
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
      <section
        className="marketing-pricing marketing-section"
        id="pricing"
        data-reveal
        aria-labelledby="pricing-title"
      >
        <div className="marketing-section-intro">
          <p className="marketing-kicker">Plans & pricing</p>
          <h2 id="pricing-title">Room to grow.</h2>
          <p>
            Choose by restaurant capacity and reporting needs. Paid checkout runs in a test
            environment.
          </p>
        </div>
        <PlanCards />
      </section>
      <section className="marketing-faq marketing-section" aria-labelledby="faq-title">
        <h2 id="faq-title">Good to know.</h2>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="marketing-final" data-reveal>
        <h2>Set up your first table.</h2>
        <Link className="marketing-button" href="/register">
          Create a free workspace <ArrowUpRight size={18} />
        </Link>
      </section>
      <footer className="marketing-footer">
        <Brand />
        <nav aria-label="Footer navigation">
          <Link href="/login">Owner & manager sign-in</Link>
          <Link href="/waiter/login">Waiter sign-in</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </footer>
    </main>
  );
}
