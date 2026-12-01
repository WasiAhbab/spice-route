"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useLiveResource } from "@/hooks/use-live-resource";
import { OrderProgress } from "./components/order-progress";
import { money } from "./order-model";
import "./order.css";
type Order = {
  order_token: string;
  status: string;
  subtotal: number;
  created_at: string;
  restaurant_name: string;
  branch_name: string;
  table_label: string | null;
  customer_note: string;
  items: { name: string; quantity: number; price: number }[];
};
export function OrderReceipt() {
  const { token } = useParams<{ token: string }>();
  const {
    data: order,
    error,
    paused,
    refresh,
  } = useLiveResource<Order>(`/public/orders/${token}`, {
    interval: 3_000,
    complete: (data) => ["SERVED", "CANCELLED"].includes(data.status),
    topic: "order-receipts",
  });
  return (
    <main className="order-page">
      <div className="order-slip" data-motion="enter">
        <p className="order-muted">SPICE ROUTE · ORDER SLIP</p>
        {error && (
          <div className="error" role="alert">
            {error}
            <button onClick={refresh}>Retry</button>
          </div>
        )}
        {!order ? (
          !error && <p role="status">Loading your order…</p>
        ) : (
          <>
            <h1>{order.restaurant_name}</h1>
            <p>
              {order.branch_name}
              {order.table_label ? ` · Table ${order.table_label}` : ""}
            </p>
            <h2>Order {order.order_token}</h2>
            <OrderProgress status={order.status} paused={paused} stale={!!error} />
            <p className="order-muted">
              {new Date(order.created_at).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" })}
            </p>
            <ul>
              {order.items.map((i, n) => (
                <li key={n}>
                  <span>
                    {i.quantity} × {i.name}
                  </span>
                  <strong>{money(i.price * i.quantity)}</strong>
                </li>
              ))}
            </ul>
            {order.customer_note && (
              <p>
                <strong>Kitchen note:</strong> {order.customer_note}
              </p>
            )}
            <p className="waiter-row">
              <strong>Total due at restaurant</strong>
              <strong>{money(order.subtotal)}</strong>
            </p>
            <div className="waiter-actions order-actions">
              <button className="secondary" onClick={refresh}>
                Refresh order
              </button>
              <button onClick={() => window.print()}>Print slip</button>
              <Link className="route-button-link" href={`/feedback/order/${token}`}>
                Leave feedback
              </Link>
            </div>
            <img
              className="order-feedback-qr"
              src={`/api/spice/public/feedback/order/${token}/qr`}
              alt="Scan to leave feedback for this order"
            />
            <p className="order-muted">
              Scan to leave feedback. No payment is collected online for this restaurant bill.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
