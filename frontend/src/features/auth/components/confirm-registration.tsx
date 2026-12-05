"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, MailCheck } from "lucide-react";
import { parsePlan, planPath } from "@/features/billing/plan-catalog";
import { ApiError, request } from "@/lib/api";
import { AuthLayout } from "./auth-layout";
import { PasswordField } from "./password-field";

export function ConfirmRegistration() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const value = window.location.hash.slice(1);
    setToken(/^[A-Za-z0-9_-]{43}$/.test(value) ? value : "");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || busy) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    setError("");
    if (new TextEncoder().encode(password).length > 72) {
      setError("Use a shorter password. Some characters use more than one byte.");
      return;
    }
    if (password !== data.get("confirmation")) {
      setError("The passwords don’t match.");
      return;
    }

    setBusy(true);
    try {
      const result = await request<{ plan?: string }>(
        "/auth/confirm-registration",
        undefined,
        "POST",
        {
          token,
          name: String(data.get("name") ?? "").trim(),
          password,
        },
      );
      const plan = parsePlan(result.plan);
      window.history.replaceState(window.history.state, "", window.location.pathname);
      router.replace(plan ? planPath("/dashboard/billing", plan) : "/dashboard");
    } catch (failure) {
      setBusy(false);
      if (failure instanceof ApiError && (failure.status === 410 || failure.status === 409)) {
        window.history.replaceState(window.history.state, "", window.location.pathname);
        setToken("");
      }
      setError(
        failure instanceof Error ? failure.message : "Could not finish signing up. Try again.",
      );
    }
  }

  return (
    <AuthLayout>
      <span className="auth-recovery-icon">
        <MailCheck size={23} aria-hidden="true" />
      </span>
      <h1>{token === "" ? "Open a new confirmation link." : "Finish creating your account."}</h1>
      {token === null ? (
        <p className="muted" role="status">
          Opening your confirmation link…
        </p>
      ) : !token ? (
        <>
          <p className="muted" role="alert">
            {error || "This confirmation link is missing, expired, or has already been used."}
          </p>
          <Link className="auth-return" href="/register">
            Request a new link <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
          <p>
            <Link className="link" href="/login">
              Back to sign in
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="muted">Enter your name and choose a password with at least 8 characters.</p>
          <form data-tutorial="confirm" onSubmit={submit}>
            <label>
              Full name
              <input name="name" autoComplete="name" maxLength={120} required />
            </label>
            <PasswordField
              label="Password"
              name="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
            />
            <PasswordField
              label="Confirm password"
              name="confirmation"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
            />
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button disabled={busy}>
              {busy ? "Creating your account…" : "Create account"}{" "}
              <ArrowUpRight size={18} aria-hidden="true" />
            </button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
