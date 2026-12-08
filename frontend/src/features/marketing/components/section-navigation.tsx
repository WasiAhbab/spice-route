"use client";

import { useSyncExternalStore } from "react";
import { CirclePlay, LayoutGrid, Tag } from "lucide-react";

const sections = [
  { href: "#features", label: "Features", Icon: LayoutGrid },
  { href: "#demo", label: "Demo shift", Icon: CirclePlay },
  { href: "#pricing", label: "Pricing", Icon: Tag },
];

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export function SectionNavigation() {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );

  return (
    <nav className="marketing-nav-links" aria-label="Main navigation">
      {sections.map(({ href, label, Icon }) => (
        <a key={href} href={href} aria-current={href === hash ? "location" : undefined}>
          <Icon size={15} strokeWidth={1.85} aria-hidden="true" />
          {label}
        </a>
      ))}
    </nav>
  );
}
