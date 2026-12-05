"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { ApiError, request, type Session } from "@/lib/api";

export function AdminLogin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const credentials = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");

    try {
      // The dedicated endpoint rejects non-admin credentials before creating a session.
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
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-access">
      <section className="admin-access-main">
        <Link className="admin-access-brand" href="/">
          <ShieldCheck size={26} /> spice route <span> / platform</span>
        </Link>
        <div className="admin-access-card">
          <div className="admin-access-icon">
            <LockKeyhole size={25} />
          </div>
          <p className="eyebrow">RESTRICTED ACCESS</p>
          <h1>Administrator sign-in</h1>
          <p className="muted">Manage the platform with your dedicated administrator account.</p>

          <form onSubmit={signIn}>
            <label>
              Administrator email
              <input name="email" type="email" autoComplete="username" required />
            </label>
            <label htmlFor="admin-password">Password</label>
            <div className="admin-access-password">
              <input
                id="admin-password"
                name="password"
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="admin-access-reveal"
                aria-label={visible ? "Hide password" : "Show password"}
                aria-pressed={visible}
                onClick={() => setVisible((value) => !value)}
              >
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="admin-access-submit" disabled={busy}>
              {busy ? "Signing in…" : "Enter control center"}
              <ArrowUpRight size={18} />
            </button>
          </form>
          <Link href="/login" className="link">
            Restaurant workspace sign-in
          </Link>
        </div>
        <small className="muted">Authorized personnel only · Platform administration</small>
      </section>
      <aside className="admin-access-aside" aria-label="Platform administration overview">
        <div className="admin-access-aside-content">
          <ShieldCheck size={48} strokeWidth={1.4} />
          <p className="eyebrow">SPICE ROUTE CONTROL CENTER</p>
          <h2>Manage the platform. Protect the workspace.</h2>
          <p>
            Account management, billing, subscription lifecycle and operational oversight in one
            place.
          </p>
          <div className="admin-access-privacy">
            <LockKeyhole size={21} />
            <span>
              Restaurant reviews, customer records and private AI reports remain outside
              administrator access.
            </span>
          </div>
        </div>
      </aside>
    </main>
  );
}
