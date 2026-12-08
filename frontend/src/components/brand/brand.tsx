import { Leaf } from "lucide-react";
import Link from "next/link";

export function Brand({ href = "/", onNavigate }: { href?: string; onNavigate?: () => void }) {
  return (
    <Link href={href} className="route-brand" aria-label="Spice Route" onNavigate={onNavigate}>
      <span className="route-brand-mark">
        <Leaf size={19} aria-hidden="true" />
      </span>
      <span>
        spice route<span className="route-brand-period">.</span>
      </span>
    </Link>
  );
}
