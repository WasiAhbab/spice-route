"use client";
import { useEffect, useState, type FormEvent } from "react";
import { request } from "@/lib/api";
import { useWorkspace } from "@/features/dashboard/hooks/workspace-context";
import "./order.css";
type Staff = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  served_orders: number;
  items_served: number;
  average_rating: number | null;
  feedback_count: number;
};
export function StaffWorkspace() {
  const { overview, branch, chooseBranch } = useWorkspace();
  const [rows, setRows] = useState<Staff[]>([]);
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  async function load() {
    if (!branch) return;
    try {
      const query = new URLSearchParams();
      if (from) query.set("from", from);
      if (to) query.set("to", to);
      setRows(await request<Staff[]>(`/staff/branches/${branch}${query.size ? `?${query}` : ""}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load staff");
    }
  }
  useEffect(() => {
    void load();
  }, [branch, from, to]);
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    setCreated("");
    try {
      await request("/staff", undefined, "POST", { ...d, branchId: branch });
      setCreated("Waiter account created. Share the sign-in details privately.");
      form.reset();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create waiter account");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="order-head">
        <div>
          <strong>Staff & service</strong>
          <div className="order-muted">Branch activity and waiter-specific guest ratings.</div>
        </div>
        <label>
          Branch
          <select value={branch} onChange={(e) => chooseBranch(e.target.value)}>
            {overview.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="waiter-error" role="alert">
          {error}
        </p>
      )}
      {created && (
        <p role="status" className="order-panel">
          {created}
        </p>
      )}
      <div className="waiter-actions">
        <label>
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <div className="waiter-list">
        {rows.map((r) => (
          <article className="waiter-card" key={r.id}>
            <div className="waiter-row">
              <div>
                <strong>{r.name}</strong>
                <small>
                  {r.email} · {r.active ? "Active" : "Inactive"}
                </small>
              </div>
              <button
                onClick={async () => {
                  try {
                    await request(`/staff/${r.id}/active`, undefined, "PATCH", {
                      active: !r.active,
                    });
                    await load();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Could not update waiter");
                  }
                }}
              >
                {r.active ? "Deactivate" : "Reactivate"}
              </button>
            </div>
            <div className="waiter-actions">
              <span>{r.served_orders} served orders</span>
              <span>{r.items_served} items served</span>
              <span>
                {r.average_rating ?? "—"} / 5 · {r.feedback_count} waiter ratings
              </span>
            </div>
          </article>
        ))}
      </div>
      {!rows.length && <p className="order-panel">No waiters are assigned to this branch yet.</p>}
      <form className="order-panel" onSubmit={add}>
        <h2>Add a waiter account</h2>
        <div className="order-grid">
          <label>
            Name
            <input name="name" required maxLength={120} />
          </label>
          <label>
            Email
            <input name="email" type="email" required maxLength={254} />
          </label>
          <label>
            Temporary password
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
        </div>
        <p className="order-muted">
          Waiter sign-in: <a href="/waiter/login">/waiter/login</a>. Share passwords privately.
        </p>
        <button disabled={busy}>{busy ? "Creating…" : "Create waiter"}</button>
      </form>
    </section>
  );
}
