"use client";

import { useState, type ReactNode } from "react";
import {
  Bell,
  CircleCheck,
  ConciergeBell,
  DoorOpen,
  Printer,
  QrCode,
  ReceiptText,
  Table2,
  XCircle,
} from "lucide-react";
import { QrPreviewDialog } from "@/features/qr-studio/components/qr-preview-dialog";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { WorkspaceIntro } from "@/features/dashboard/components/workspace-intro";
import { useLayoutMotion } from "@/components/motion/use-layout-motion";
import { publishLiveUpdate, useLiveResource } from "@/hooks/use-live-resource";
import { request } from "@/lib/api";
import { money, tableName, type TableCheck } from "../order-model";
import { CheckSplit } from "./check-split";
import { TableCheckSummary } from "./table-check-summary";

type Table = {
  id: string;
  label: string;
  visit_id: string | null;
  qr_available?: boolean;
  total: number;
  open_tickets: number;
  closed_split_id?: string | null;
  bill_requested_at: string | null;
  service_requested_at: string | null;
};

const hasRequest = (table: Table) => Boolean(table.bill_requested_at || table.service_requested_at);
const floorViews = [
  { id: "all", label: "All tables", Icon: Table2 },
  { id: "open", label: "Open visits", Icon: DoorOpen },
  { id: "requests", label: "Guest requests", Icon: Bell },
] as const;

export function TableFloor({
  branch,
  location,
  canShowQr,
}: {
  branch: string;
  location?: ReactNode;
  canShowQr: boolean;
}) {
  const path = `/orders/branches/${branch}`;
  const live = useLiveResource<Table[]>(branch ? path + "/visits" : null, {
    interval: 5_000,
    topic: `orders:${branch}`,
  });
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [closed, setClosed] = useState<{ label: string; visit: string }>();
  const [qrTable, setQrTable] = useState<Table>();
  const [dialog, setDialog] = useState<DialogSpec>();
  const [view, setView] = useState<(typeof floorViews)[number]["id"]>("all");
  const tables = live.data ?? [];
  const active = tables.filter((table) => table.visit_id);
  const requests = active.filter(hasRequest);
  const visible = view === "requests" ? requests : view === "open" ? active : tables;
  const layout = useLayoutMotion(visible.map((table) => table.id).join("|"));
  const metrics = [
    { label: "Available tables", total: tables.length - active.length, Icon: Table2 },
    { label: "Open visits", total: active.length, Icon: DoorOpen },
    { label: "Tables with requests", total: requests.length, Icon: Bell },
  ];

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
    if (action === "close") setClosed({ label: table.label, visit: table.visit_id });
    live.refresh();
    publishLiveUpdate(`orders:${branch}`);
  }

  async function showCheck(label: string, visit: string) {
    const check = await request<TableCheck>(`${path}/checks/${visit}`);
    setDialog({
      title: `Check for ${label}`,
      description: "Shared total across all rounds at this table.",
      dismissLabel: "Done",
      fields: (
        <div className="service-check-print">
          <TableCheckSummary check={check} />
          <CheckSplit branch={branch} visit={visit} />
          <button
            type="button"
            className="secondary service-no-print"
            onClick={() => window.print()}
          >
            <Printer size={16} aria-hidden="true" /> Print check
          </button>
        </div>
      ),
    });
  }

  if (!branch) {
    return (
      <div className="order-panel service-location-picker">
        {location}
        <p>Choose a branch to open its table floor.</p>
      </div>
    );
  }
  return (
    <section className="service-floor table-floor" aria-label="Dining room floor">
      <WorkspaceIntro
        title="Floor status"
        description="Guests scan the table QR to order. Their first order opens the visit automatically."
        icon={ConciergeBell}
        tone="garden"
      >
        {location && <div className="service-location-picker">{location}</div>}
      </WorkspaceIntro>
      <dl className="service-floor-metrics">
        {metrics.map(({ label, total, Icon }) => (
          <div key={label}>
            <dt>
              <Icon size={16} aria-hidden="true" />
              {label}
            </dt>
            <dd>{live.data ? total : "—"}</dd>
          </div>
        ))}
      </dl>
      {(error || live.error) && (
        <p className="error" role="alert">
          {error || live.error}{" "}
          <button type="button" onClick={live.refresh}>
            Refresh
          </button>
        </p>
      )}
      {message && (
        <p className="service-floor-message" role="status">
          <CircleCheck size={17} aria-hidden="true" />
          {message}
        </p>
      )}
      {live.loading && (
        <p className="order-panel" role="status">
          Loading tables…
        </p>
      )}
      {live.data?.length === 0 && (
        <p className="order-panel">Add a table and enable it in Tables & QR to begin.</p>
      )}
      {!!tables.length && (
        <div className="service-floor-views" role="group" aria-label="Filter tables">
          {floorViews.map(({ id, label, Icon }) => (
            <button
              className="secondary"
              type="button"
              key={id}
              aria-pressed={view === id}
              onClick={() => setView(id)}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      )}
      {!!tables.length && !visible.length && (
        <p className="order-panel" role="status">
          {view === "open" ? "No tables are open." : "No tables are requesting service."}
        </p>
      )}
      <div className="service-table-grid" ref={layout}>
        {visible.map((table) => (
          <article
            className="order-panel service-table"
            key={table.id}
            data-motion-id={table.id}
            data-active={!!table.visit_id}
            data-attention={hasRequest(table)}
            aria-busy={busy === table.id}
          >
            <header>
              <span className="service-table-icon">
                <Table2 size={18} aria-hidden="true" />
              </span>
              <h3>{table.label}</h3>
              <span className="service-table-state">{table.visit_id ? "Open" : "Available"}</span>
            </header>
            {table.visit_id ? (
              <>
                <p className="service-table-total">
                  <strong>{money(table.total)}</strong>
                  <span>{table.open_tickets} in progress</span>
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
                    onClick={() => {
                      const visit = table.visit_id;
                      if (visit) void work(table, () => showCheck(table.label, visit));
                    }}
                  >
                    <ReceiptText size={16} aria-hidden="true" /> View check
                  </button>
                  {(table.bill_requested_at || table.service_requested_at) && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={!!busy}
                      onClick={() => void work(table, () => update(table, "acknowledge"))}
                    >
                      <CircleCheck size={16} aria-hidden="true" /> Clear requests
                    </button>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    data-tutorial="close-check"
                    disabled={!!busy || table.open_tickets > 0}
                    onClick={() =>
                      setDialog({
                        title: `Close ${table.label}?`,
                        description:
                          "This ends the visit and closes guest access to its bill. The next party can scan and order again.",
                        submitLabel: "Close check",
                        submit: async () => update(table, "close"),
                      })
                    }
                  >
                    <XCircle size={16} aria-hidden="true" /> Close check
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                data-tutorial="visit"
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
                <DoorOpen size={17} aria-hidden="true" />{" "}
                {busy === table.id ? "Opening…" : "Open visit"}
              </button>
            )}
            {canShowQr && table.qr_available !== false && (
              <button
                type="button"
                className="secondary"
                onClick={() => setQrTable(table)}
                aria-label={`View QR for ${table.label}`}
              >
                <QrCode size={17} aria-hidden="true" /> View QR
              </button>
            )}
            {table.closed_split_id && table.closed_split_id !== closed?.visit && (
              <button
                className="secondary"
                type="button"
                disabled={!!busy}
                onClick={() => {
                  const visit = table.closed_split_id;
                  if (visit) void work(table, () => showCheck(table.label, visit));
                }}
              >
                <ReceiptText size={16} aria-hidden="true" /> Recent split check
              </button>
            )}
          </article>
        ))}
      </div>
      {closed && (
        <button
          className="secondary"
          type="button"
          onClick={() => {
            setError("");
            void showCheck(closed.label, closed.visit).catch((failure: unknown) => {
              setError(
                failure instanceof Error ? failure.message : "Could not load the closed check.",
              );
            });
          }}
        >
          <ReceiptText size={16} aria-hidden="true" /> View latest closed check · {closed.label}
        </button>
      )}
      {canShowQr && qrTable && (
        <QrPreviewDialog
          branch={branch}
          table={{ ...qrTable, active: true }}
          close={() => setQrTable(undefined)}
        />
      )}
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(undefined)} />}
    </section>
  );
}
