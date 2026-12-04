import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Brand } from "@/components/brand/brand";
import "../styles/restaurant-auth.css";

export function AuthLayout({
  children,
  signInOptions = false,
}: {
  children: ReactNode;
  signInOptions?: boolean;
}) {
  return (
    <main className="auth-layout">
      <section className="auth-form">
        <Brand />
        <div className="auth-inner" data-motion="enter">
          {children}
        </div>
        {signInOptions && (
          <nav className="auth-role-links" aria-label="Other sign-in options">
            <Link href="/waiter/login">Waiter sign-in</Link>
            <Link href="/admin/login">Platform admin</Link>
          </nav>
        )}
      </section>
      <aside className="auth-art">
        <Image
          src="/images/bistro-before-service.webp"
          alt=""
          fill
          sizes="(max-width: 680px) 0px, 50vw"
        />
        <div className="auth-art-caption">
          <h2>Ready for service.</h2>
          <p>Menus, kitchen tickets, and guest feedback in your restaurant workspace.</p>
        </div>
      </aside>
    </main>
  );
}
