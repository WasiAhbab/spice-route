import Link from "next/link";
import { ArrowUpRight, QrCode, Sparkles, MessageSquare } from "lucide-react";
export function Hero(){
  return <section className="marketing-hero">
    <div className="marketing-hero-copy">
      <span className="marketing-kicker">BUILT FOR HOSPITALITY · MADE FOR GROWTH</span>
      <h1>Every table<br/>has a story.<br/><em>Make it count.</em></h1>
      <p>Listen to your guests, discover what matters, and give every location a better way to improve. One simple QR code connects the dining room to your decisions.</p>
      <div className="marketing-actions"><Link className="marketing-button" href="/register">Start for free <ArrowUpRight size={18}/></Link><a className="marketing-outline" href="#demo">Explore the product</a></div>
      <small>No credit card required. Your guests never need an account.</small>
    </div>
    <div className="hero-art">
      <div className="hero-art-caption"><span>THE ART OF LISTENING</span><span>01 / THE TABLE</span></div>
      <div className="hero-table">
        <div className="hero-plate"><div className="hero-plate-inner"><span/><span/><span/><span/><span/></div></div>
        <div className="hero-napkin"/>
        <div className="hero-cutlery"><i/><i/></div>
        <div className="hero-table-card"><QrCode size={45}/><strong>How was your visit?</strong><small>Scan · Share · Improve</small></div>
      </div>
      <div className="hero-float"><MessageSquare size={18}/><div><strong>Every opinion matters.</strong><small>From a guest's words to your next decision.</small></div></div>
      <div className="hero-insight"><Sparkles size={16}/> Meaningful insights, not just stars.</div>
    </div>
  </section>;
}
