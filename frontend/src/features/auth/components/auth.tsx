"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { request, type Session } from "@/lib/api";
import { formatPrice, planPath, plans, type PlanName } from "@/features/billing/plan-catalog";
import { ArrowUpRight, Leaf } from "lucide-react";

type AuthProps = { initialRegister?: boolean; selectedPlan?: PlanName };

function authDestination(session: Session, selectedPlan?: PlanName): string {
  if (session.role === "ADMIN") return "/admin";
  if (session.role === "OWNER" && selectedPlan) {
    return planPath("/dashboard/billing", selectedPlan);
  }

  return "/dashboard";
}

export default function Auth({ initialRegister = false, selectedPlan }: AuthProps) {
  const register = initialRegister;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(Boolean(selectedPlan));
  const router = useRouter();
  const selection = plans.find((plan) => plan.id === selectedPlan);

  // A signed-in owner can continue directly to checkout without creating another account.
  useEffect(() => {
    if (!selectedPlan) {
      setChecking(false);
      return;
    }

    let active = true;
    setChecking(true);
    request<Session>("/auth/me")
      .then((session) => {
        if (!active) return;
        router.replace(authDestination(session, selectedPlan));
      })
      .catch(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [router, selectedPlan]);

  return (
    <main className="auth-layout">
      <section className="auth-form">
        <div className="brand">
          <Leaf size={25} /> spice route<span> / workspace</span>
        </div>
        <div className="auth-inner">
          <p className="eyebrow">GUEST EXPERIENCE PLATFORM</p>
          <h1>{register ? "Create your workspace." : "Welcome back."}</h1>
          <p className="muted">
            {register
              ? "Start listening to your guests today."
              : "Sign in to see what your guests are saying."}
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
          {checking && <p role="status" className="muted">Checking your workspace…</p>}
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
                router.replace(authDestination(session, selectedPlan));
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
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete={register ? "new-password" : "current-password"}
              />
            </label>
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
          <p className="muted">
            <Link className="link" href="/admin/login">Platform administrator sign-in</Link>
          </p>
        </div>
        <small>Built for hospitality. Designed for people.</small>
      </section>
      <section className="auth-art">
        <div className="orb" />
        <div className="art-content">
          <p className="eyebrow">01 / THE BIG PICTURE</p>
          <h2>
            Good food.
            <br />
            Better listening.
          </h2>
          <p>Every table has a story. Bring them together.</p>
          <div className="art-card">
            <span>Guest experience</span>
            <strong>Listen. Learn. Improve.</strong>
            <div className="art-bars">
              {[36, 52, 41, 72, 59, 85, 68, 94].map((h, i) => (
                <i key={i} style={{ height: h }} />
              ))}
            </div>
            <small>Illustrative analytics preview</small>
          </div>
        </div>
      </section>
    </main>
  );
}
