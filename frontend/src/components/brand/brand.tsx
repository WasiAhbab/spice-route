import { Leaf } from "lucide-react";
import Link from "next/link";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="route-brand">
      <span className="route-brand-mark">
        <Leaf size={19} aria-hidden="true" />
      </span>
      <span>
        spice route<span className="route-brand-period">.</span>
      </span>
    </Link>
  );
}
