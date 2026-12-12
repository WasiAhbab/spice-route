"use client";

import { useState } from "react";
import { ResourceDialog } from "@/features/dashboard/components/resource-dialog";
import type { MenuOrder } from "../hooks/use-menu-order";
import { money } from "../order-model";
import { Quantity } from "./menu-browser";
import { OrderCart } from "./order-cart";

export function OrderReview({
  order,
  staff = false,
  tables = [],
  tableStatus = "ready",
  retryTables,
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
  tableStatus?: "loading" | "error" | "ready";
  retryTables?: () => void;
  onPlaced: (result: { order_token: string; public_token: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const waitingForTables = staff && tableStatus !== "ready";
  const canSubmit =
    order.pending ||
    (!orderingPaused && !waitingForTables && order.count > 0 && !order.unavailableCount);

  return (
    <>
      <OrderCart order={order} review={() => setOpen(true)} staff={staff} />
      {open && (
        <ResourceDialog
          close={() => setOpen(false)}
          className="cart-dialog"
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
            submitDisabled: !canSubmit,
            fields: order.pending ? null : (
              <div className="cart-review">
                {orderingPaused && (
                  <p className="cart-stock-notice" role="status">
                    QR ordering is paused. Your selections are saved here. Ask your waiter to order.
                  </p>
                )}
                {order.unavailableCount > 0 && (
                  <div className="cart-stock-notice" role="status">
                    <span>Some selections are no longer available.</span>
                    <button type="button" className="secondary" onClick={order.clearUnavailable}>
                      Remove unavailable items
                    </button>
                  </div>
                )}
                {waitingForTables && (
                  <div className="cart-stock-notice" role="status">
                    {tableStatus === "loading" ? (
                      "Loading tables…"
                    ) : (
                      <>
                        <span>Couldn’t load the table list.</span>
                        <button type="button" className="secondary" onClick={retryTables}>
                          Retry tables
                        </button>
                      </>
                    )}
                  </div>
                )}
                {staff && tableStatus === "ready" && (
                  <label>
                    Table
                    <select name="tableId" defaultValue="">
                      <option value="">Counter order (no table)</option>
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
                      addDisabled={(order.amounts[line.item.id] ?? 0) >= 50}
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
