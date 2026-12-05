"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AuthLayout } from "./auth-layout";
import { PasswordField } from "./password-field";
import { useRouter } from "next/navigation";
import { ApiError, request, type Session } from "@/lib/api";
import { formatPrice, planPath, plans, type PlanName } from "@/features/billing/plan-catalog";
import { paymentPath } from "@/features/billing/checkout";
import { ArrowUpRight, MailCheck } from "lucide-react";

type AuthProps = { initialRegister?: boolean; selectedPlan?: PlanName; paymentReference?: string };

function authDestination(
  session: Session,
  selectedPlan?: PlanName,
  paymentReference?: string,
): string {
  if (session.role === "ADMIN") return "/admin";
  if (session.role === "OWNER" && paymentReference) return paymentPath(paymentReference);
  if (session.role === "OWNER" && selectedPlan) {
    return planPath("/dashboard/billing", selectedPlan);
  }

  return "/dashboard";
}

export default function Auth({
  initialRegister = false,
  selectedPlan,
  paymentReference,
}: AuthProps) {
  const register = initialRegister;
  const [error, setError] = useState("");
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [delivery, setDelivery] = useState<{ localInbox: boolean }>();
  const [status, setStatus] = useState("");
  const inboxHeading = useRef<HTMLHeadingElement>(null);
  const [checking, setChecking] = useState(Boolean(selectedPlan || paymentReference));
  const router = useRouter();
  const selection = plans.find((plan) => plan.id === selectedPlan);

  useEffect(() => {
    if (delivery) inboxHeading.current?.focus();
  }, [delivery]);

  async function sendConfirmation(resending = false) {
    setBusy(true);
    setError("");
    setAlreadyRegistered(false);
    setStatus("");
    try {
      const result = await request<{ localInbox: boolean }>("/auth/register", undefined, "POST", {
        email: email.trim(),
        plan: selectedPlan,
      });
      if (resending) setStatus("A new link was requested. Check your inbox in a moment.");
      else setDelivery(result);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) {
        setAlreadyRegistered(true);
        setDelivery(undefined);
      }
      setError(failure instanceof Error ? failure.message : "Could not request a link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  // A signed-in owner can continue directly to checkout without creating another account.
  useEffect(() => {
    if (!selectedPlan && !paymentReference) {
      setChecking(false);
      return;
    }

    let active = true;
    setChecking(true);
    request<Session>("/auth/me")
      .then((session) => {
        if (!active) return;
        router.replace(authDestination(session, selectedPlan, paymentReference));
      })
      .catch(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [router, selectedPlan, paymentReference]);

  if (delivery) {
    return (
      <AuthLayout signInOptions>
        <span className="auth-recovery-icon">
          <MailCheck size={23} aria-hidden="true" />
        </span>
        <h1 ref={inboxHeading} tabIndex={-1}>
          {delivery.localInbox ? "Check your local inbox." : "Check your email."}
        </h1>
        <p className="muted">
          We sent a confirmation link to <strong>{email.trim()}</strong>. The link expires in 24
          hours. Check your spam folder if it’s missing.
        </p>
        {delivery.localInbox && (
          <a className="auth-return" href="http://localhost:8025" target="_blank" rel="noreferrer">
            Open local inbox <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) void sendConfirmation(true);
          }}
        >
          {status && <p role="status">{status}</p>}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy}>
            {busy ? "Requesting…" : "Resend confirmation"}{" "}
            <ArrowUpRight size={18} aria-hidden="true" />
          </button>
        </form>
        <button
          className="auth-return auth-change-email"
          type="button"
          disabled={busy}
          onClick={() => {
            setDelivery(undefined);
            setError("");
            setStatus("");
          }}
        >
          Change email address
        </button>
        <p className="muted">
          Already have an account?{" "}
          <Link className="link" href={planPath("/login", selectedPlan)}>
            Sign in
          </Link>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout signInOptions>
      <h1>{register ? "Create your workspace." : "Welcome back."}</h1>
      <p className="muted">
        {register
          ? "Start with your email address. We’ll send you a link to set your password and create your workspace."
          : "Sign in with your restaurant owner or manager account."}
      </p>
      {selection && (
        <div className="auth-plan-selection">
          <div>
            <small>Your selected plan</small>
            <strong>
              {selection.name} · ৳{formatPrice(selection.price)}
              {selection.price ? "/month" : " forever"}
            </strong>
          </div>
          <Link href="/#pricing">Change plan</Link>
        </div>
      )}
      {paymentReference && (
        <p className="auth-plan-selection">Sign in to check your subscription payment.</p>
      )}
      {checking && (
        <p role="status" className="muted">
          Checking your workspace…
        </p>
      )}
      <form
        data-tutorial={register ? "signup" : undefined}
        onSubmit={async (e) => {
          e.preventDefault();
          if (checking || busy) return;
          if (register) {
            await sendConfirmation();
            return;
          }
          setBusy(true);
          setError("");
          const data = Object.fromEntries(new FormData(e.currentTarget));
          try {
            const session = await request<Session>("/auth/login", undefined, "POST", data);
            router.replace(authDestination(session, selectedPlan, paymentReference));
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Email address
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@restaurant.com"
            maxLength={254}
            readOnly={busy}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setAlreadyRegistered(false);
              setError("");
            }}
          />
        </label>
        {!register && (
          <div className="auth-password-group">
            <PasswordField
              label="Password"
              name="password"
              minLength={8}
              autoComplete="current-password"
            />
            <Link className="auth-forgot-link" href="/forgot-password">
              Forgot password?
            </Link>
          </div>
        )}
        {error && (
          <div role="alert" className="error auth-form-error">
            <p>{error}</p>
            {alreadyRegistered && (
              <div className="auth-account-actions">
                <Link href={planPath("/login", selectedPlan)}>Sign in</Link>
                <Link href="/forgot-password">Forgot password?</Link>
              </div>
            )}
          </div>
        )}
        <button disabled={busy || checking}>
          {busy
            ? register
              ? "Sending link…"
              : "Signing in…"
            : register
              ? "Email me a confirmation link"
              : "Sign in"}{" "}
          <ArrowUpRight size={18} />
        </button>
      </form>
      {!alreadyRegistered && (
        <p className="muted">
          {register ? "Already registered?" : "New to Spice Route?"}{" "}
          <Link className="link" href={planPath(register ? "/login" : "/register", selectedPlan)}>
            {register ? "Sign in" : "Create an account"}
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
