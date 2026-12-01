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
}: {
  order: MenuOrder;
  staff?: boolean;
  tables?: { id: string; label: string }[];
  onPlaced: (result: { order_token: string; public_token: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {order.count > 0 && (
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
            <button onClick={() => setOpen(true)}>
              Review order <ArrowRight size={17} />
            </button>
          </div>
        </div>
      )}
      {open && (
        <ResourceDialog
          close={() => setOpen(false)}
          spec={{
            title: staff ? "Review this ticket" : "Review your order",
            description: staff
              ? "Check the quantities before sending the ticket to the kitchen."
              : "Check your items before sending them to the kitchen. Pay at the restaurant.",
            submitLabel: staff ? "Send order" : "Place order",
            fields: (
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
                {order.lines.map(({ item, quantity }) => (
                  <div className="cart-review-line" key={item.id}>
                    <div>
                      <strong>{item.name}</strong>
                      <small>{money(item.price * quantity)}</small>
                    </div>
                    <Quantity
                      item={item}
                      count={quantity}
                      change={(delta) => order.changeQuantity(item.id, delta)}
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
              const result = await order.place(
                String(data.get("note") ?? ""),
                String(data.get("tableId") ?? "") || undefined,
              );
              onPlaced(result);
            },
          }}
        />
      )}
    </>
  );
}
