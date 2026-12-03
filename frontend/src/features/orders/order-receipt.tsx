"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { useLiveResource } from "@/hooks/use-live-resource";
import { OrderProgress } from "./components/order-progress";
import { OrderArrival, type ServiceEstimate } from "./components/order-arrival";
import { ReceiptActions } from "./components/receipt-actions";
import { TicketLineDetails } from "./components/ticket-line-details";
import { money, statusLabel, tableName, type TicketLine } from "./order-model";
import "./order.css";
import "./styles/order-slip-actions.css";

type Order = {
  order_token: string;
  status: string;
  subtotal: number;
  created_at: string;
  restaurant_name: string;
  branch_name: string;
  table_label: string | null;
  service_estimate?: ServiceEstimate | null;
  items: TicketLine[];
};

const localTime = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});
const placedTime = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  dateStyle: "medium",
  timeStyle: "short",
});

export function OrderReceipt() {
  const { token } = useParams<{ token: string }>();
  const [tableMenu, setTableMenu] = useState("");
  const [notice, setNotice] = useState<{
    token: string;
    loading: boolean;
    text: string;
    status?: string;
  }>();
  const checking = useRef<string | undefined>(undefined);
  const current = notice?.token === token ? notice : undefined;

  useEffect(() => {
    setTableMenu("");
    try {
      const menuToken = sessionStorage.getItem(`spice:order-menu:${token}`) ?? "";
      if (/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(menuToken)) {
        setTableMenu(`/menu/${menuToken}`);
      }
    } catch {
      /* The order slip remains usable when browser storage is blocked. */
    }
  }, [token]);

  const {
    data: order,
    error,
    paused,
    refresh,
    checkNow,
    lastUpdated,
  } = useLiveResource<Order>(`/public/orders/${token}`, {
    interval: 3_000,
    complete: (data) => ["SERVED", "CANCELLED"].includes(data.status),
    topic: "order-receipts",
  });

  async function checkOrder() {
    if (checking.current === token) return;
    checking.current = token;
    setNotice({ token, loading: true, text: "Checking with the kitchen…" });
    const result = await checkNow();
    if (checking.current !== token) return;
    checking.current = undefined;
    if (!result.data) {
      setNotice({ token, loading: false, text: result.error });
      return;
    }
    const label = result.data.status === "NEW" ? "Received" : statusLabel(result.data.status);
    const message = result.data.status === order?.status ? "No status change" : "Order updated";
    setNotice({ token, loading: false, text: `${message} · ${label}`, status: result.data.status });
  }

  return (
    <main className="order-page">
      <article className="order-slip order-slip-v2" data-motion="enter">
        <header className="receipt-heading spice-banner">
          <p className="receipt-heading-label">Order slip</p>
          {order && (
            <>
              <h1>{order.restaurant_name}</h1>
              <p>
                {order.branch_name}
                {order.table_label ? ` · ${tableName(order.table_label)}` : ""}
              </p>
              <h2>Order {order.order_token}</h2>
            </>
          )}
        </header>
        {error && !order && (
          <div className="error" role="alert">
            {error}{" "}
            <button type="button" onClick={refresh}>
              Try again
            </button>
          </div>
        )}
        {!order ? (
          !error && <p role="status">Loading your order…</p>
        ) : (
          <>
            <div className="receipt-tracking">
              <OrderArrival estimate={order.service_estimate} stale={paused || !!error} />
              <OrderProgress status={order.status} paused={paused} stale={!!error} />
              <div className="receipt-check">
                <button
                  type="button"
                  className="secondary"
                  disabled={current?.loading}
                  onClick={() => void checkOrder()}
                >
                  <RefreshCw
                    size={16}
                    className={current?.loading ? "spin" : undefined}
                    aria-hidden="true"
                  />
                  {current?.loading ? "Checking…" : "Refresh order"}
                </button>
                <span>{lastUpdated ? `Last checked ${localTime.format(lastUpdated)}` : ""}</span>
                <p role="status">
                  {(!current?.status || current.status === order.status ? current?.text : "") ||
                    (error ? "Could not check the latest status. Try refreshing." : "")}
                </p>
              </div>
            </div>
            <section className="receipt-purchase" aria-label="Items ordered">
              <div className="receipt-purchase-heading">
                <h3>Your order</h3>
                <time dateTime={order.created_at}>
                  {placedTime.format(new Date(order.created_at))}
                </time>
              </div>
              <ul>
                {order.items.map((item, index) => (
                  <li key={index}>
                    <span>
                      {item.quantity} × {item.name}
                      <TicketLineDetails line={item} />
                    </span>
                    <strong>{money(item.price * item.quantity)}</strong>
                  </li>
                ))}
              </ul>
              <div className="receipt-total">
                <strong>
                  {order.status === "CANCELLED" ? "Order subtotal" : "Total due at restaurant"}
                </strong>
                <strong>{money(order.subtotal)}</strong>
              </div>
            </section>
            <ReceiptActions token={token} tableMenu={tableMenu} status={order.status} />
          </>
        )}
      </article>
    </main>
  );
}
