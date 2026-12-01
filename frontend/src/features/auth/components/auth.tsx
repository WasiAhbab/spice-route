"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Brand } from "@/components/brand/brand";
import "../styles/restaurant-auth.css";
import { useRouter } from "next/navigation";
import { request, type Session } from "@/lib/api";
import { formatPrice, planPath, plans, type PlanName } from "@/features/billing/plan-catalog";
import { paymentPath } from "@/features/billing/checkout";
import { ArrowUpRight, Eye, EyeOff } from "lucide-react";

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
  const [busy, setBusy] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [checking, setChecking] = useState(Boolean(selectedPlan || paymentReference));
  const router = useRouter();
  const selection = plans.find((plan) => plan.id === selectedPlan);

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

  return (
    <main className="auth-layout">
      <section className="auth-form">
        <Brand />
        <div className="auth-inner" data-motion="enter">
          <h1>{register ? "Create your workspace." : "Welcome back."}</h1>
          <p className="muted">
            {register
              ? "Set up your restaurant, invite staff, and create your first table menu."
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
            onSubmit={async (e) => {
              e.preventDefault();
              if (checking || busy) return;
              setBusy(true);
              setError("");
              const data = Object.fromEntries(new FormData(e.currentTarget));
              try {
                const session = await request<Session>(
                  `/auth/${register ? "register" : "login"}`,
                  undefined,
                  "POST",
                  data,
                );
                router.replace(authDestination(session, selectedPlan, paymentReference));
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {register && (
              <label>
                Full name
                <input name="name" required autoComplete="name" />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@restaurant.com"
              />
            </label>
            <div className="auth-password">
              <label htmlFor="restaurant-password">Password</label>
              <div>
                <input
                  id="restaurant-password"
                  name="password"
                  type={passwordVisible ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete={register ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  aria-label={passwordVisible ? "Hide password" : "Show password"}
                  aria-pressed={passwordVisible}
                  onClick={() => setPasswordVisible(!passwordVisible)}
                >
                  {passwordVisible ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button disabled={busy || checking}>
              {busy ? "Please wait…" : register ? "Create account" : "Sign in"}{" "}
              <ArrowUpRight size={18} />
            </button>
          </form>
          <p className="muted">
            {register ? "Already registered?" : "New to Spice Route?"}{" "}
            <Link className="link" href={planPath(register ? "/login" : "/register", selectedPlan)}>
              {register ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
        <nav className="auth-role-links" aria-label="Other sign-in options">
          <Link href="/waiter/login">Waiter sign-in</Link>
          <Link href="/admin/login">Platform admin</Link>
        </nav>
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
