"use client";

import { useState } from "react";
import { Bell, Printer, ReceiptText, Table2 } from "lucide-react";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { publishLiveUpdate, useLiveResource } from "@/hooks/use-live-resource";
import { request } from "@/lib/api";
import { money, tableName, type TableCheck } from "../order-model";
import { TableCheckSummary } from "./table-check-summary";

type Table = {
  id: string;
  label: string;
  visit_id: string | null;
  code: string | null;
  total: number;
  open_tickets: number;
  bill_requested_at: string | null;
  service_requested_at: string | null;
};

export function TableFloor({ branch }: { branch: string }) {
  const path = `/orders/branches/${branch}`;
  const live = useLiveResource<Table[]>(branch ? path + "/visits" : null, {
    interval: 5_000,
    topic: `orders:${branch}`,
  });
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<DialogSpec>();
  const active = live.data?.filter((table) => table.visit_id) ?? [];
  const needsAttention = active.filter(
    (table) => table.bill_requested_at || table.service_requested_at,
  ).length;

  async function work(table: Table, task: () => Promise<void>) {
    setBusy(table.id);
    setError("");
    setMessage("");
    try {
      await task();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the table.");
    } finally {
      setBusy("");
    }
  }

  async function update(table: Table, action: "acknowledge" | "close") {
    if (!table.visit_id) return;
    await request(`${path}/visits/${table.id}/${table.visit_id}`, undefined, "PATCH", { action });
    setMessage(
      action === "close"
        ? `${tableName(table.label)} is closed.`
        : `Requests for ${table.label} cleared.`,
    );
    live.refresh();
    publishLiveUpdate(`orders:${branch}`);
  }

  if (!branch) return <p className="order-panel">Choose a branch to open its table floor.</p>;
  return (
    <section className="service-floor">
      <header className="order-panel service-floor-head">
        <div>
          <h2>Floor status</h2>
          <p>
            Open a visit, share its six-digit code with guests, and close the check after service.
          </p>
        </div>
        <span aria-live="polite">
          {active.length} open · {needsAttention} requesting help or a bill
        </span>
      </header>
      {(error || live.error) && (
        <p className="error" role="alert">
          {error || live.error}{" "}
          <button type="button" onClick={live.refresh}>
            Refresh
          </button>
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {live.loading && (
        <p className="order-panel" role="status">
          Loading tables…
        </p>
      )}
      {live.data?.length === 0 && (
        <p className="order-panel">Add a table and enable it in Tables & QR to begin.</p>
      )}
      <div className="service-table-grid">
        {live.data?.map((table) => (
          <article
            className="order-panel service-table"
            key={table.id}
            data-active={!!table.visit_id}
            data-attention={!!(table.bill_requested_at || table.service_requested_at)}
          >
            <header>
              <Table2 size={18} aria-hidden="true" />
              <h3>{table.label}</h3>
              <span>{table.visit_id ? "Open" : "Available"}</span>
            </header>
            {table.visit_id ? (
              <>
                <div className="service-code">
                  <span>Guest code</span>
                  <strong>{table.code}</strong>
                </div>
                <p className="service-table-total">
                  {money(table.total)} · {table.open_tickets} in progress
                </p>
                {table.bill_requested_at && (
                  <p className="service-request">
                    <ReceiptText size={16} aria-hidden="true" /> Bill requested
                  </p>
                )}
                {table.service_requested_at && (
                  <p className="service-request">
                    <Bell size={16} aria-hidden="true" /> Waiter requested
                  </p>
                )}
                <div className="service-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={!!busy}
                    onClick={() =>
                      void work(table, async () => {
                        const check = await request<TableCheck>(`${path}/checks/${table.visit_id}`);
                        setDialog({
                          title: `Check for ${table.label}`,
                          description: "Shared total across all rounds at this table.",
                          dismissLabel: "Done",
                          fields: (
                            <div className="service-check-print">
                              <TableCheckSummary check={check} />
                              <button
                                type="button"
                                className="secondary service-no-print"
                                onClick={() => window.print()}
                              >
                                <Printer size={16} /> Print check
                              </button>
                            </div>
                          ),
                        });
                      })
                    }
                  >
                    View check
                  </button>
                  {(table.bill_requested_at || table.service_requested_at) && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={!!busy}
                      onClick={() => void work(table, () => update(table, "acknowledge"))}
                    >
                      Clear requests
                    </button>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    disabled={!!busy || table.open_tickets > 0}
                    onClick={() =>
                      setDialog({
                        title: `Close ${table.label}?`,
                        description:
                          "Guests will need a new table code to send another order. This records the close of service.",
                        submitLabel: "Close check",
                        submit: async () => update(table, "close"),
                      })
                    }
                  >
                    Close check
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                disabled={!!busy}
                onClick={() =>
                  void work(table, async () => {
                    await request(`${path}/visits/${table.id}`, undefined, "POST");
                    setMessage(`${tableName(table.label)} is open.`);
                    live.refresh();
                    publishLiveUpdate(`orders:${branch}`);
                  })
                }
              >
                Open visit
              </button>
            )}
          </article>
        ))}
      </div>
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(undefined)} />}
    </section>
  );
}
