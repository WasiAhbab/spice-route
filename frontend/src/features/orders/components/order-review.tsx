"use client";

import { useState } from "react";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { ResourceDialog } from "@/features/dashboard/components/resource-dialog";
import type { MenuOrder } from "../hooks/use-menu-order";
import { money } from "../order-model";
import { Quantity } from "./menu-browser";

export function OrderReview({
  order,
  staff = false,
  tables = [],
  onPlaced,
  visitCode,
  orderingPaused,
  rememberCode,
}: {
  order: MenuOrder;
  staff?: boolean;
  visitCode?: string;
  orderingPaused?: boolean;
  rememberCode?: (code: string) => void;
  tables?: { id: string; label: string }[];
  onPlaced: (result: { order_token: string; public_token: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {(order.count > 0 || order.pending) && (
        <div className="order-cart motion-cart">
          <div className="order-cart-inner">
            <div className="cart-summary" aria-live="polite" aria-atomic="true">
              <ShoppingBag size={21} aria-hidden="true" />
              <div>
                <strong key={order.total} className="motion-tally">
                  {money(order.total)}
                </strong>
                <small>
                  {order.count} {order.count === 1 ? "item" : "items"}
                </small>
              </div>
            </div>
            <button disabled={orderingPaused && !order.pending} onClick={() => setOpen(true)}>
              {order.pending ? "Check submission" : "Review order"} <ArrowRight size={17} />
            </button>
          </div>
        </div>
      )}
      {open && (
        <ResourceDialog
          close={() => setOpen(false)}
          spec={{
            title: order.pending
              ? "Check your submission"
              : staff
                ? "Review this ticket"
                : "Review your order",
            description: order.pending
              ? "Check the same order with the kitchen before sending another."
              : staff
                ? "Check the quantities before sending the ticket to the kitchen."
                : "Check your items before sending them to the kitchen. Pay at the restaurant.",
            submitLabel: order.pending ? "Check submission" : staff ? "Send order" : "Place order",
            fields: order.pending ? null : (
              <div className="cart-review">
                {order.unavailableCount > 0 && (
                  <div className="cart-stock-notice" role="status">
                    <span>Some selections are no longer available.</span>
                    <button type="button" className="secondary" onClick={order.clearUnavailable}>
                      Remove unavailable items
                    </button>
                  </div>
                )}
                {staff && tables.length > 0 && (
                  <label>
                    Table
                    <select name="tableId" defaultValue="">
                      <option value="">No table</option>
                      {tables.map((table) => (
                        <option key={table.id} value={table.id}>
                          {table.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {!staff && (
                  <label>
                    Table code
                    <input
                      name="visitCode"
                      inputMode="numeric"
                      maxLength={6}
                      pattern="[0-9]{6}"
                      required
                      defaultValue={visitCode}
                      placeholder="Six digits from your waiter"
                    />
                  </label>
                )}
                {order.lines.map((line) => (
                  <div className="cart-review-line" key={line.key}>
                    <div>
                      <strong>{line.item.name}</strong>
                      {!!line.options.length && (
                        <small>{line.options.map((option) => option.name).join(" · ")}</small>
                      )}
                      {line.note && <small>{line.note}</small>}
                      <small>{money(line.unitPrice * line.quantity)}</small>
                    </div>
                    <Quantity
                      item={line.item}
                      count={line.quantity}
                      change={(delta) => order.changeLine(line, delta)}
                    />
                  </div>
                ))}
                {!order.lines.length && <p>Your order is empty. Add an item to continue.</p>}
                <p className="cart-review-total">
                  <strong>Total</strong> <strong>{money(order.total)}</strong>
                </p>
                <label>
                  Kitchen note{" "}
                  <textarea
                    name="note"
                    placeholder="Optional instructions"
                    maxLength={500}
                    rows={2}
                  />
                </label>
              </div>
            ),
            submit: async (data) => {
              if (order.pending) {
                onPlaced(await order.retryOrder());
                return;
              }
              const submittedCode = String(data.get("visitCode") ?? "") || undefined;
              if (submittedCode) rememberCode?.(submittedCode);
              const result = await order.place(
                String(data.get("note") ?? ""),
                String(data.get("tableId") ?? "") || undefined,
                submittedCode,
              );
              onPlaced(result);
            },
          }}
        />
      )}
    </>
  );
}
