"use client";

import { useState } from "react";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { publishLiveUpdate, useLiveResource } from "@/hooks/use-live-resource";
import { request } from "@/lib/api";
import { money, type TableCheck } from "../order-model";
import { TableCheckSummary } from "./table-check-summary";

type Settings = { qr_orders_paused: boolean; qr_pause_message: string };
type Shift = {
  date: string;
  tickets: { served: number; cancelled: number; in_progress: number; served_total: number };
  closed_checks: { id: string; label: string; closed_at: string; total: number }[];
};

export function ServiceControls({ branch }: { branch: string }) {
  const path = `/orders/branches/${branch}`;
  const [date, setDate] = useState("");
  const [dialog, setDialog] = useState<DialogSpec>();
  const [error, setError] = useState("");
  const [loadingCheck, setLoadingCheck] = useState(false);
  const settings = useLiveResource<Settings>(path + "/service-settings", {
    interval: 15_000,
    topic: "table-ordering",
  });
  const shift = useLiveResource<Shift>(path + "/shift" + (date ? `?date=${date}` : ""), {
    interval: 10_000,
    topic: `orders:${branch}`,
  });
  const paused = settings.data?.qr_orders_paused;

  function toggle() {
    if (paused === undefined) return;
    setDialog({
      title: paused ? "Resume QR ordering?" : "Pause QR ordering?",
      description: paused
        ? "Guests with an active table code can send new orders again."
        : "Guests can browse the menu. Waiters and the kitchen can continue handling orders.",
      submitLabel: paused ? "Resume QR orders" : "Pause QR orders",
      fields: paused ? undefined : (
        <label>
          Message for guests
          <textarea
            name="message"
            maxLength={160}
            rows={2}
            defaultValue="The kitchen is busy. Please ask your waiter to order."
          />
        </label>
      ),
      submit: async (form) => {
        await request(path + "/service-settings", undefined, "PATCH", {
          paused: !paused,
          message: String(form.get("message") ?? ""),
        });
        settings.refresh();
        publishLiveUpdate("table-ordering");
      },
    });
  }

  async function viewCheck(id: string, label: string) {
    setError("");
    setLoadingCheck(true);
    try {
      const check = await request<TableCheck>(`${path}/checks/${id}`);
      setDialog({
        title: `Closed check for ${label}`,
        description: "Recorded at the end of this table visit.",
        dismissLabel: "Done",
        fields: (
          <div className="service-check-print">
            <TableCheckSummary check={check} />
            <button
              type="button"
              className="secondary service-no-print"
              onClick={() => window.print()}
            >
              Print check
            </button>
          </div>
        ),
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load the check.");
    } finally {
      setLoadingCheck(false);
    }
  }

  return (
    <section className="order-panel service-shift">
      <div className="service-floor-head">
        <div>
          <h2>Shift summary</h2>
          <p>Ticket totals and closed table checks for the selected day.</p>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={paused === undefined}
          onClick={toggle}
        >
          {paused ? "Resume QR orders" : "Pause QR orders"}
        </button>
      </div>
      {paused && <p role="status">Guest QR ordering is paused.</p>}
      <label>
        Service date (Dhaka time)
        <input
          type="date"
          value={date || shift.data?.date || ""}
          onChange={(event) => setDate(event.target.value)}
        />
      </label>
      {(error || settings.error || shift.error) && (
        <p className="error" role="alert">
          {error || settings.error || shift.error}
        </p>
      )}
      {shift.loading && <p role="status">Loading shift…</p>}
      {shift.data && (
        <>
          <dl className="service-shift-stats">
            <div>
              <dt>Served</dt>
              <dd>{shift.data.tickets.served}</dd>
            </div>
            <div>
              <dt>In progress</dt>
              <dd>{shift.data.tickets.in_progress}</dd>
            </div>
            <div>
              <dt>Canceled</dt>
              <dd>{shift.data.tickets.cancelled}</dd>
            </div>
            <div>
              <dt>Value served</dt>
              <dd>{money(shift.data.tickets.served_total)}</dd>
            </div>
          </dl>
          {shift.data.closed_checks.length ? (
            <details>
              <summary>
                {shift.data.closed_checks.length}{" "}
                {shift.data.closed_checks.length === 1 ? "closed check" : "closed checks"}
              </summary>
              <ul className="service-close-list">
                {shift.data.closed_checks.map((check) => (
                  <li key={check.id}>
                    <span>
                      {check.label} · {money(check.total)}
                    </span>
                    <button
                      type="button"
                      className="secondary"
                      disabled={loadingCheck}
                      onClick={() => void viewCheck(check.id, check.label)}
                    >
                      View check
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            <p>No table checks were closed on this date.</p>
          )}
        </>
      )}
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(undefined)} />}
    </section>
  );
}
