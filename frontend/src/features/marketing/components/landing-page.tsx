import Link from "next/link";
import { ArrowUpRight, Leaf, Building2, MessageSquare, Sparkles, ShieldCheck } from "lucide-react";
import { Hero } from "./hero";
import { ProductDemo } from "./product-demo";
import { PlanCards } from "@/features/billing/components/plan-cards";
import "../styles/marketing.css";

const features=[
  {icon:Building2,title:"One workspace, every location",text:"Bring restaurants, branches and tables together. Give each branch manager the access they need."},
  {icon:MessageSquare,title:"Feedback that finds you",text:"Every guest can scan, rate and share their experience in English, Bangla or Banglish."},
  {icon:Sparkles,title:"Turn comments into decisions",text:"Generate AI summaries with evidence-supported findings. Revisit saved reports without using your allowance again."},
  {icon:ShieldCheck,title:"Private by design",text:"Guest feedback belongs to your authorized workspace. Platform administration does not expose your private reviews."},
];
const faqs=[
  ["Do guests need to install an app?","No. They can scan a table's QR code and use their phone browser."],
  ["Can I manage more than one location?","Yes. Each plan has its own restaurant, branch and table limits."],
  ["Can I keep my printed QR codes?","Yes. Downloading or previewing a QR does not change the existing table token. Only explicit regeneration replaces it."],
  ["Will I be charged for a sandbox payment?","No. This release uses the SSLCOMMERZ test environment. Paid-tier access is demonstrated without real charges."],
  ["What happens to my data if my plan expires?","Your existing data remains in your workspace. New resource creation follows your current plan limits."],
];
export default function LandingPage(){
  return <main className="marketing">
    <nav className="marketing-nav" aria-label="Public navigation">
      <Link className="brand" href="/"><Leaf size={25}/> spice route<span> / guest experience</span></Link>
      <div className="marketing-nav-links"><a href="#features">Features</a><a href="#demo">How it works</a><a href="#pricing">Pricing</a></div>
      <div className="marketing-nav-actions"><Link href="/login">Sign in</Link><Link className="marketing-button" href="/register">Get started <ArrowUpRight size={16}/></Link></div>
    </nav>
    <Hero/>
    <section className="marketing-strip"><span>QR FEEDBACK</span><span>MULTI-LOCATION MANAGEMENT</span><span>AI INTELLIGENCE</span><span>BUILT FOR EVERY GUEST</span></section>
    <ProductDemo/>
    <section className="marketing-features" id="features">
      <span className="marketing-kicker">A BETTER WAY TO LISTEN</span><h2>Make room for better experiences.</h2>
      <div className="marketing-feature-grid">{features.map(({icon:Icon,title,text})=><article key={title}><Icon size={30}/><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>
    <section className="marketing-pricing" id="pricing">
      <span className="marketing-kicker">SIMPLE, TRANSPARENT PRICING</span><h2>Start small. Grow with confidence.</h2>
      <p>Choose the capacity that fits your restaurant business. Sandbox checkout only; no real payments are accepted.</p><PlanCards/>
    </section>
    <section className="marketing-faq"><span className="marketing-kicker">QUESTIONS, ANSWERED</span><h2>Good to know.</h2>
      {faqs.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
    <section className="marketing-final"><div><span className="marketing-kicker">THE NEXT CHAPTER</span><h2>Better listening starts here.</h2></div><Link className="marketing-button" href="/register">Create your workspace <ArrowUpRight size={18}/></Link></section>
    <footer className="marketing-footer"><Link className="brand" href="/"><Leaf/> spice route</Link><span>Built for hospitality. Designed for people.</span><Link href="/login">Sign in</Link><a href="#pricing">Pricing</a><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></footer>
  </main>;
}
