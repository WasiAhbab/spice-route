"use client";

import { useState } from "react";
import { Bell, ReceiptText } from "lucide-react";
import { request } from "@/lib/api";
import type { TableCheck } from "../order-model";
import { CheckSplit } from "./check-split";
import { TableCheckSummary } from "./table-check-summary";

export function GuestTableCheck({
  token,
  code,
  setCode,
}: {
  token: string;
  code: string;
  setCode: (value: string) => void;
}) {
  const [loaded, setLoaded] = useState<{ code: string; check: TableCheck }>();
  const check = loaded?.code === code ? loaded.check : undefined;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load(action: "view" | "bill" | "service") {
    if (busy || !/^[0-9]{6}$/.test(code)) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const summary = await request<TableCheck>(
        `/public/orders/table/${token}/check`,
        undefined,
        "POST",
        { code, action },
      );
      setLoaded({ code, check: summary });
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
        <p>
          Use the six-digit code from your waiter to view this visit’s check or request service.
        </p>
        <label>
          Table code
          <input
            autoComplete="off"
            inputMode="numeric"
            value={code}
            disabled={busy}
            maxLength={6}
            onChange={(event) => {
              setCode(event.target.value.replace(/[^0-9]/g, ""));
              setLoaded(undefined);
              setMessage("");
              setError("");
            }}
          />
        </label>
        <div className="service-actions">
          <button
            className="secondary"
            type="button"
            disabled={busy || code.length !== 6}
            onClick={() => void load("view")}
          >
            View check
          </button>
          <button
            className="secondary"
            type="button"
            disabled={busy || code.length !== 6 || check?.bill_requested}
            onClick={() => void load("bill")}
          >
            {check?.bill_requested ? "Bill requested" : "Request bill"}
          </button>
          <button
            className="secondary"
            type="button"
            disabled={busy || code.length !== 6 || check?.service_requested}
            onClick={() => void load("service")}
          >
            <Bell size={15} aria-hidden="true" />
            {check?.service_requested ? "Service requested" : "Call waiter"}
          </button>
        </div>
        {busy && <p role="status">Updating your table…</p>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        {check && (
          <>
            <TableCheckSummary check={check} />
            <CheckSplit key={code} token={token} code={code} />
          </>
        )}
      </details>
    </section>
  );
}
