"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, KeyRound, MailCheck } from "lucide-react";
import { ApiError, request } from "@/lib/api";
import { AuthLayout } from "./auth-layout";
import { PasswordField } from "./password-field";

function RecoveryNotice({
  complete,
  localInbox = false,
}: {
  complete: boolean;
  localInbox?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const Icon = complete ? KeyRound : MailCheck;
  useEffect(() => heading.current?.focus(), []);

  return (
    <>
      <span className="auth-recovery-icon">
        <Icon size={23} aria-hidden="true" />
      </span>
      <h1 ref={heading} tabIndex={-1}>
        {complete
          ? "Password updated."
          : localInbox
            ? "Check your local inbox."
            : "Check your email."}
      </h1>
      <p className="muted">
        {complete
          ? "Sign in with your new password. Your previous sessions have been signed out."
          : localInbox
            ? "For a valid workspace account, the reset link goes to the local inbox. It expires in 30 minutes."
            : "If this email belongs to a workspace account, you’ll receive a reset link. It expires in 30 minutes. Check your spam folder if it doesn’t arrive."}
      </p>
      {localInbox && (
        <p>
          <a className="auth-return" href="http://localhost:8025" target="_blank" rel="noreferrer">
            Open local inbox <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </p>
      )}
      <Link className="auth-return" href="/login">
        <ArrowLeft size={17} aria-hidden="true" /> Back to sign in
      </Link>
    </>
  );
}

export function ForgotPassword() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [delivery, setDelivery] = useState<{ localInbox: boolean }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const email = new FormData(event.currentTarget).get("email");
    setBusy(true);
    setError("");
    try {
      setDelivery(
        await request<{ localInbox: boolean }>("/auth/forgot-password", undefined, "POST", {
          email,
        }),
      );
    } catch (failure) {
      setError(
        failure instanceof ApiError ? failure.message : "Could not send a reset link. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      {delivery ? (
        <RecoveryNotice complete={false} localInbox={delivery.localInbox} />
      ) : (
        <>
          <h1>Forgot your password?</h1>
          <p className="muted">Enter the email address you use to sign in to Spice Route.</p>
          <form onSubmit={submit}>
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@restaurant.com"
                maxLength={254}
                required
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy}>
              {busy ? "Requesting…" : "Email me a reset link"}{" "}
              <ArrowUpRight size={18} aria-hidden="true" />
            </button>
          </form>
          <Link className="auth-return" href="/login">
            <ArrowLeft size={17} aria-hidden="true" /> Back to sign in
          </Link>
        </>
      )}
    </AuthLayout>
  );
}

const tokenFormat = /^[A-Za-z0-9_-]{43}$/;

export function ResetPassword() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    const linkToken = window.location.hash.slice(1);
    if (!linkToken) {
      setToken((value) => value ?? "");
      return;
    }
    window.history.replaceState(window.history.state, "", window.location.pathname);
    setToken(tokenFormat.test(linkToken) ? linkToken : "");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || busy) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    setError("");
    if (new TextEncoder().encode(password).length > 72) {
      setError("Use a password of 8–72 bytes. Some characters use more than one byte.");
      return;
    }
    if (password !== data.get("confirmation")) {
      setError("The passwords don’t match.");
      return;
    }
    setBusy(true);
    try {
      await request("/auth/reset-password", undefined, "POST", { token, password });
      setToken("");
      setComplete(true);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 410) {
        setToken("");
      } else {
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Could not reset your password. Try again.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      {complete ? (
        <RecoveryNotice complete />
      ) : (
        <>
          <h1>Reset your password.</h1>
          {token === null ? (
            <p className="muted" role="status">
              Opening your reset link…
            </p>
          ) : !token ? (
            <>
              <p className="muted" role="alert">
                This reset link is invalid or has expired.
              </p>
              <Link className="auth-return" href="/forgot-password">
                Request a new link <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            </>
          ) : (
            <>
              <p className="muted">Choose a new password with at least 8 characters.</p>
              <form onSubmit={submit}>
                <PasswordField
                  label="New password"
                  name="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                />
                <PasswordField
                  label="Confirm new password"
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
                <button type="submit" disabled={busy}>
                  {busy ? "Updating password…" : "Update password"}{" "}
                  <ArrowUpRight size={18} aria-hidden="true" />
                </button>
              </form>
            </>
          )}
        </>
      )}
    </AuthLayout>
  );
}
