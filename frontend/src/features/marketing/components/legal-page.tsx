import { Brand } from "@/components/brand/brand";
import Link from "next/link";
import type { ReactNode } from "react";
import "../styles/legal-page.css";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="legal-page">
      <header>
        <Brand />
        <Link className="route-button-link" href="/">
          Back to home
        </Link>
      </header>
      <article>
        <h1>{title}</h1>
        {children}
      </article>
    </main>
  );
}
