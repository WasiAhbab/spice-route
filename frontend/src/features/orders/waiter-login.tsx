"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Brand } from "@/components/brand/brand";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { request, type Session } from "@/lib/api";
import "./order.css";
export function WaiterLogin() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    try {
      const session = await request<Session>("/auth/waiter/login", undefined, "POST", {
        email: form.get("email"),
        password: form.get("password"),
      });
      if (session.role !== "WAITER") throw new Error("This sign-in is for waiter accounts.");
      router.replace("/waiter/orders");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="order-page waiter-sign-in">
      <form className="waiter-form" onSubmit={submit} data-motion="enter">
        <header className="waiter-sign-in-header spice-banner">
          <Brand />
          <h1>Waiter sign in</h1>
          <p>Use the account your restaurant owner set up for you.</p>
        </header>
        {error && (
          <p className="waiter-error" role="alert">
            {error}
          </p>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <button disabled={busy}>
          {busy ? "Signing in…" : "Sign in"} <ArrowUpRight size={18} aria-hidden="true" />
        </button>
        <Link className="link" href="/login">
          Owner and manager sign-in
        </Link>
      </form>
    </main>
  );
}
