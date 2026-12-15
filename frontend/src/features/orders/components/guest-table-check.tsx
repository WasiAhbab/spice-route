"use client";

import { useState } from "react";
import { Bell, ReceiptText } from "lucide-react";
import { guestReceipts } from "../guest-receipts";
import { ApiError, request } from "@/lib/api";
import type { TableCheck } from "../order-model";
import { CheckSplit } from "./check-split";
import { TableCheckSummary } from "./table-check-summary";

export function GuestTableCheck({ token, visitKey }: { token: string; visitKey: string }) {
  const [receipts] = useState(() => guestReceipts(token, visitKey));
  const [loaded, setLoaded] = useState<{ check: TableCheck; receipt: string }>();
  const check = loaded?.check;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!receipts.length) return null;

  async function load(action: "view" | "bill" | "service") {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      for (const code of receipts) {
        try {
          const check = await request<TableCheck>(
            `/public/orders/table/${token}/check`,
            undefined,
            "POST",
            { code, action },
          );
          setLoaded({ check, receipt: code });
          break;
        } catch (failure) {
          // The latest round might still be waiting for kitchen acceptance.
          // Only try an earlier receipt when the server explicitly refused this one.
          if (!(failure instanceof ApiError && failure.status === 403 && code !== receipts.at(-1)))
            throw failure;
        }
      }
      if (action !== "view")
        setMessage(
          action === "bill"
            ? "The team has your bill request."
            : "The team has your service request.",
        );
    } catch (failure) {
      setLoaded(undefined);
      setError(failure instanceof Error ? failure.message : "Could not reach the table check.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="order-panel guest-table-check">
      <details>
        <summary>
          <ReceiptText size={19} aria-hidden="true" /> Table check & service
        </summary>
        <p>After the kitchen accepts your order, view the bill or call your waiter here.</p>
        <div className="service-actions">
          <button
            className="secondary"
            type="button"
            disabled={busy}
            onClick={() => void load("view")}
          >
            View check
          </button>
          <button
            className="secondary"
            type="button"
            disabled={busy || check?.bill_requested}
            onClick={() => void load("bill")}
          >
            {check?.bill_requested ? "Bill requested" : "Request bill"}
          </button>
          <button
            className="secondary"
            type="button"
            disabled={busy || check?.service_requested}
            onClick={() => void load("service")}
          >
            <Bell size={15} aria-hidden="true" />
            {check?.service_requested ? "Service requested" : "Call waiter"}
          </button>
        </div>
        {busy && <p role="status">Updating your table…</p>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        {loaded && (
          <>
            <TableCheckSummary check={loaded.check} />
            <CheckSplit token={token} code={loaded.receipt} visitKey={visitKey} />
          </>
        )}
      </details>
    </section>
  );
}
