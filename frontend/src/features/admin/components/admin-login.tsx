"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand/brand";
import { ApiError, request, type Session } from "@/lib/api";
import "../styles/admin-access.css";

export function AdminLogin() {
  const router = useRouter();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const credentials = Object.fromEntries(new FormData(event.currentTarget));
    submitting.current = true;
    setBusy(true);
    setError("");

    try {
      await request<Session>("/auth/admin/login", undefined, "POST", credentials);
      router.replace("/admin");
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.status === 401
          ? "Invalid administrator email or password."
          : failure instanceof Error
            ? failure.message
            : "Sign-in failed. Please try again.",
      );
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="admin-access">
      <section className="admin-access-main">
        <header>
          <Brand />
        </header>
        <div className="admin-access-card">
          <p className="admin-access-kicker">
            <ShieldCheck size={16} aria-hidden="true" /> Platform access
          </p>
          <h1>Administrator sign-in</h1>
          <p className="admin-access-intro">
            Use your administrator account to open the Spice Route platform.
          </p>
          <form onSubmit={signIn} aria-busy={busy}>
            <label>
              Administrator email
              <span className="admin-access-field">
                <Mail size={17} aria-hidden="true" />
                <input
                  name="email"
                  type="email"
                  autoComplete="section-platform username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </span>
            </label>
            <div className="admin-access-password">
              <label htmlFor="admin-password">Password</label>
              <div className="admin-access-field">
                <LockKeyhole size={17} aria-hidden="true" />
                <input
                  id="admin-password"
                  name="password"
                  type={visible ? "text" : "password"}
                  autoComplete="section-platform current-password"
                  required
                />
                <button
                  type="button"
                  className="admin-access-reveal"
                  aria-label={visible ? "Hide password" : "Show password"}
                  aria-controls="admin-password"
                  onClick={() => setVisible((value) => !value)}
                >
                  {visible ? (
                    <EyeOff size={19} aria-hidden="true" />
                  ) : (
                    <Eye size={19} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            {error && (
              <p className="admin-access-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="admin-access-submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in to platform"}{" "}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
          <Link href="/login" className="admin-access-return">
            <ArrowLeft size={16} aria-hidden="true" /> Restaurant workspace sign-in
          </Link>
        </div>
      </section>
      <aside className="admin-access-aside" aria-labelledby="admin-access-aside-title">
        <div className="admin-access-aside-content">
          <span className="admin-access-aside-icon">
            <ShieldCheck size={25} strokeWidth={1.5} aria-hidden="true" />
          </span>
          <h2 id="admin-access-aside-title">Platform operations</h2>
          <p>Manage restaurant access, subscriptions, payment records, and renewal notices.</p>
        </div>
      </aside>
    </main>
  );
}
