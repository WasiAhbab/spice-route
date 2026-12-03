"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  ChefHat,
  ChevronDown,
  CircleCheck,
  CircleX,
  ClipboardCheck,
  Clock3,
  ConciergeBell,
  ReceiptText,
} from "lucide-react";
import { money, statusLabel, tableName, type Ticket } from "../order-model";
import { TicketLineDetails } from "./ticket-line-details";

type OrderEvent = {
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  details: string;
  created_at: string;
};

export type HistoryOrder = Ticket & { timeline: OrderEvent[] };

const time = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  hour: "numeric",
  minute: "2-digit",
});

const statusIcons = {
  NEW: Clock3,
  ACCEPTED: ClipboardCheck,
  PREPARING: ChefHat,
  READY: ConciergeBell,
  SERVED: CircleCheck,
  CANCELLED: CircleX,
};

const events: Record<string, string> = {
  CREATED: "Order placed",
  WAITER_ASSIGNMENT: "Waiter assignment",
  ESTIMATE: "Wait estimate updated",
  ITEM_VOIDED: "Item voided",
};

function eventTitle(event: OrderEvent) {
  if (event.event_type === "STATUS" && event.to_status) return statusLabel(event.to_status);
  if (event.event_type === "ITEM_VOIDED" && event.to_status === "CANCELLED") {
    return "Item voided and order canceled";
  }
  return events[event.event_type] ?? "Order updated";
}

export function OrderHistoryCard({ order }: { order: HistoryOrder }) {
  const id = useId();
  const [detail, setDetail] = useState<"unopened" | "open" | "closed">("unopened");
  const open = detail === "open";
  const StatusIcon = statusIcons[order.status as keyof typeof statusIcons] ?? Clock3;
  const issuedAt = time.format(new Date(order.created_at));
  const count = order.items.reduce((sum, item) => sum + (item.voided_at ? 0 : item.quantity), 0);
  const source = order.source === "QR" ? "Guest QR" : "Staff order";

  return (
    <article className="history-order" data-motion-id={order.id} data-open={open}>
      <div className="history-order-head">
        <button
          type="button"
          className="history-order-trigger"
          id={`${id}-button`}
          aria-expanded={open}
          aria-controls={`${id}-details`}
          onClick={() => setDetail(open ? "closed" : "open")}
        >
          <span className="history-order-identity">
            <span className="history-order-icon">
              <ReceiptText size={20} aria-hidden="true" />
            </span>
            <span>
              <strong>{order.order_token}</strong>
              <span className="history-order-meta">
                {order.table_label ? tableName(order.table_label) : "Counter"} · {source}
              </span>
            </span>
          </span>
          <span className="history-order-status" data-status={order.status}>
            <StatusIcon size={14} aria-hidden="true" />
            {statusLabel(order.status)}
          </span>
          <time className="history-order-time" dateTime={order.created_at}>
            {issuedAt}
          </time>
          <span className="history-order-total">
            <strong>{money(order.subtotal)}</strong>
            <span>
              {count} {count === 1 ? "item" : "items"}
            </span>
          </span>
          <ChevronDown className="history-order-chevron" size={18} aria-hidden="true" />
        </button>
        {order.public_token && (
          <Link
            className="history-slip"
            href={`/order/${order.public_token}`}
            aria-label={`Open printable slip for ${order.order_token}`}
          >
            <ReceiptText size={16} aria-hidden="true" />
            <span>Slip</span>
          </Link>
        )}
      </div>

      <div className="history-order-reveal" id={`${id}-details`} aria-hidden={!open} inert={!open}>
        <div className="history-order-clip">
          {detail !== "unopened" && (
            <div className="history-order-detail">
              <section aria-label="Order items" className="history-detail-items">
                <h4>Order items</h4>
                <ul className="history-item-list">
                  {order.items.map((item, index) => (
                    <li key={item.id ?? index} data-voided={!!item.voided_at}>
                      <span className="history-item-quantity">{item.quantity}×</span>
                      <span className="history-item-description">
                        <strong>{item.name}</strong>
                        <TicketLineDetails line={item} />
                      </span>
                      {!item.voided_at && (
                        <span className="history-item-price">
                          {money(item.quantity * item.price)}
                        </span>
                      )}
                    </li>
                  ))}
                  {!order.items.length && (
                    <li className="history-detail-empty">No items recorded.</li>
                  )}
                </ul>
                {order.waiter_name && (
                  <p className="history-waiter">
                    {order.status === "SERVED" ? "Served by" : "Assigned waiter"}{" "}
                    <strong>{order.waiter_name}</strong>
                  </p>
                )}
                {order.customer_note && (
                  <p className="history-kitchen-note">
                    <strong>Kitchen note</strong> {order.customer_note}
                  </p>
                )}
              </section>

              <section className="history-detail-timeline" aria-label="Order timeline">
                <h4>Order timeline</h4>
                {order.timeline.length ? (
                  <ol className="history-timeline">
                    {order.timeline.map((event, index) => (
                      <li key={`${event.created_at}-${event.event_type}-${index}`}>
                        <div>
                          <strong>{eventTitle(event)}</strong>
                          {event.details && <p>{event.details}</p>}
                        </div>
                        <time dateTime={event.created_at}>
                          {time.format(new Date(event.created_at))}
                        </time>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="history-detail-empty">No activity recorded for this order yet.</p>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
