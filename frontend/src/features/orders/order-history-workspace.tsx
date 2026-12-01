"use client";
import Link from "next/link";
import { useLiveResource } from "@/hooks/use-live-resource";
import { useWorkspace } from "@/features/dashboard/hooks/workspace-context";
import { money, statusLabel, tableName } from "./order-model";
import "./order.css";
import { TicketLineDetails } from "./components/ticket-line-details";
import type { TicketLine } from "./order-model";
type Order = {
  id: string;
  order_token: string;
  public_token: string;
  status: string;
  subtotal: number;
  created_at: string;
  restaurant_name: string;
  branch_name: string;
  table_label: string | null;
  customer_note: string;
  items: TicketLine[];
  timeline: {
    event_type: string;
    from_status: string | null;
    to_status: string | null;
    details: string;
    created_at: string;
  }[];
};
export function OrderHistoryWorkspace() {
  const { overview, branch, chooseBranch } = useWorkspace();
  const { data, loading, error, refresh } = useLiveResource<Order[]>(
    branch ? `/orders/branches/${branch}/history` : null,
    { interval: 10_000, topic: `orders:${branch}` },
  );
  const rows = data ?? [];
  return (
    <section>
      <div className="order-head">
        <div>
          <strong>Order history</strong>
          <div className="order-muted">Recent checks, kitchen notes, and status timeline.</div>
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
        <div className="error" role="alert">
          {error}
          <button onClick={refresh}>Retry</button>
        </div>
      )}
      {loading ? (
        <p>Loading recent orders…</p>
      ) : rows.length === 0 ? (
        <p className="order-panel">No orders yet for this branch.</p>
      ) : (
        <div className="waiter-list">
          {rows.map((o) => (
            <article className="waiter-card" key={o.id}>
              <div className="waiter-row">
                <div>
                  <strong>{o.order_token}</strong>
                  <small>
                    {o.restaurant_name} · {o.branch_name}
                    {o.table_label ? ` · ${tableName(o.table_label)}` : " · Waiter order"}
                  </small>
                  <small>
                    {new Date(o.created_at).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" })}
                  </small>
                </div>
                <span className="order-status" data-status={o.status}>
                  {statusLabel(o.status)}
                </span>
              </div>
              <ul>
                {o.items.map((i, n) => (
                  <li key={i.id ?? n} data-voided={!!i.voided_at}>
                    <div>
                      {i.quantity} × {i.name}
                      <TicketLineDetails line={i} />
                    </div>
                    {!i.voided_at && <span>{money(i.quantity * i.price)}</span>}
                  </li>
                ))}
              </ul>
              {o.customer_note && (
                <p>
                  <strong>Kitchen note:</strong> {o.customer_note}
                </p>
              )}
              <details>
                <summary>Order timeline</summary>
                <ol>
                  {o.timeline.map((t, i) => (
                    <li key={i}>
                      {t.to_status
                        ? `${t.from_status || "Created"} → ${t.to_status}`
                        : t.event_type}{" "}
                      · {t.details}{" "}
                      <small>
                        {new Date(t.created_at).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" })}
                      </small>
                    </li>
                  ))}
                </ol>
              </details>
              <div className="waiter-row">
                <strong>{money(o.subtotal)}</strong>
                <Link href={`/order/${o.public_token}`}>Open printable slip</Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
