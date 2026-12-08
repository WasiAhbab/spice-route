"use client";

import { useState } from "react";
import {
  CalendarDays,
  ClipboardList,
  Clock3,
  ConciergeBell,
  PauseCircle,
  PlayCircle,
  ReceiptText,
  XCircle,
} from "lucide-react";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { publishLiveUpdate, useLiveResource } from "@/hooks/use-live-resource";
import { request } from "@/lib/api";
import { money, type TableCheck } from "../order-model";
import { CheckSplit } from "./check-split";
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
  const counts = shift.data?.tickets;
  const stats = counts
    ? [
        { label: "Served", value: counts.served, Icon: ConciergeBell },
        { label: "In progress", value: counts.in_progress, Icon: Clock3 },
        { label: "Canceled", value: counts.cancelled, Icon: XCircle },
        { label: "Value served", value: money(counts.served_total), Icon: ReceiptText },
      ]
    : [];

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
            <CheckSplit branch={branch} visit={id} />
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
          <h2>
            <ClipboardList size={20} aria-hidden="true" /> Shift summary
          </h2>
          <p>Ticket totals and closed table checks for the selected day.</p>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={paused === undefined}
          onClick={toggle}
        >
          {paused ? (
            <PlayCircle size={17} aria-hidden="true" />
          ) : (
            <PauseCircle size={17} aria-hidden="true" />
          )}
          {paused ? "Resume QR orders" : "Pause QR orders"}
        </button>
      </div>
      {paused && (
        <p className="service-pause-notice" role="status">
          <PauseCircle size={17} aria-hidden="true" /> Guest QR ordering is paused.
        </p>
      )}
      <label>
        <span className="service-date-label">
          <CalendarDays size={16} aria-hidden="true" /> Service date (Dhaka time)
        </span>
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
            {stats.map(({ label, value, Icon }) => (
              <div key={label}>
                <dt>
                  <Icon size={15} aria-hidden="true" />
                  {label}
                </dt>
                <dd>{value}</dd>
              </div>
            ))}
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
