"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLayoutMotion } from "@/components/motion/use-layout-motion";
import { ArrowRight, ChefHat } from "lucide-react";
import { useTicketBoard } from "../hooks/use-ticket-board";
import { money, statusLabel, tableName, type Ticket, type TicketLine } from "../order-model";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { TicketLineDetails } from "./ticket-line-details";
import { ticketCorrection } from "./ticket-correction";
import { ticketEstimate } from "./ticket-estimate";
import "../styles/ticket-board.css";

const lanes = [
  { status: "NEW", title: "Incoming", next: "ACCEPTED", action: "Accept order" },
  { status: "ACCEPTED", title: "Accepted", next: "PREPARING", action: "Start preparing" },
  { status: "PREPARING", title: "Preparing", next: "READY", action: "Mark ready" },
  { status: "READY", title: "Ready to serve", next: "SERVED", action: "Mark served" },
] as const;

const time = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  hour: "numeric",
  minute: "2-digit",
});

function TicketCard({
  ticket,
  action,
  correct,
  updateEstimate,
}: {
  ticket: Ticket;
  action?: ReactNode;
  correct?: (line?: TicketLine) => void;
  updateEstimate?: () => void;
}) {
  const age = Math.max(0, Math.floor((Date.now() - Date.parse(ticket.created_at)) / 60_000));
  return (
    <article className="ticket-card" data-motion-id={ticket.id}>
      <div className="ticket-heading">
        <div>
          <strong>{ticket.order_token}</strong>
          <small>
            {ticket.table_label ? tableName(ticket.table_label) : "Waiter order"} ·{" "}
            {time.format(new Date(ticket.created_at))}
            {action && (
              <span className="ticket-age" data-late={age >= 15}>
                {" "}
                · {age} min
              </span>
            )}
          </small>
        </div>
        <span className="order-status" data-status={ticket.status}>
          {statusLabel(ticket.status)}
        </span>
      </div>
      <ul>
        {ticket.items.map((item, index) => (
          <li key={item.id ?? index} data-voided={!!item.voided_at}>
            <div>
              <strong>{item.quantity}×</strong> {item.name}
              <TicketLineDetails line={item} />
            </div>
            {correct && item.id && !item.voided_at && (
              <button
                type="button"
                className="secondary ticket-void"
                aria-label={`Void ${item.name}`}
                onClick={() => correct(item)}
              >
                Void
              </button>
            )}
          </li>
        ))}
      </ul>
      {ticket.customer_note && <p className="ticket-note">{ticket.customer_note}</p>}
      {action ?? <strong>{money(ticket.subtotal)}</strong>}
      {(updateEstimate || (correct && ticket.status !== "READY")) && (
        <div className="ticket-secondary-actions">
          {updateEstimate && (
            <button type="button" className="secondary" onClick={updateEstimate}>
              {ticket.service_estimate_at ? "Edit guest wait" : "Update guest wait"}
            </button>
          )}
          {correct && ticket.status !== "READY" && (
            <button type="button" className="secondary" onClick={() => correct()}>
              Cancel ticket
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export function TicketBoard({
  branch,
  view = "kitchen",
  corrections = false,
}: {
  branch: string;
  corrections?: boolean;
  view?: "kitchen" | "history";
}) {
  const { tickets, loading, error, actionError, announcement, paused, busy, advance, refresh } =
    useTicketBoard(branch, view);
  const [dialog, setDialog] = useState<DialogSpec>();
  const layout = useLayoutMotion(
    tickets.map((ticket) => `${ticket.id}:${ticket.status}`).join("|"),
  );
  const issue = actionError || error;
  const focusTicket = useRef<string>(undefined);
  const refreshButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const id = focusTicket.current;
    if (busy || !id) return;
    focusTicket.current = undefined;
    const node = Array.from(
      layout.current?.querySelectorAll<HTMLElement>("[data-motion-id]") ?? [],
    ).find((card) => card.dataset.motionId === id);
    (node?.querySelector("button") ?? refreshButton.current)?.focus({ preventScroll: true });
  }, [busy, layout]);
  if (!branch) return <p className="order-panel">Choose a branch to see its orders.</p>;
  if (loading)
    return (
      <div className="ticket-skeleton" role="status">
        Loading tickets…
      </div>
    );
  return (
    <div>
      <span className="motion-sr-status" role="status">
        {announcement}
      </span>
      {issue && (
        <div className="error" role="alert">
          {issue}
          <button onClick={refresh}>Retry</button>
        </div>
      )}
      {view === "history" ? (
        tickets.length ? (
          <div className="ticket-history" ref={layout}>
            {tickets.map((ticket) => (
              <TicketCard key={ticket.id} ticket={ticket} />
            ))}
          </div>
        ) : (
          <p className="order-panel">No recent orders for this branch.</p>
        )
      ) : (
        <>
          <div className="ticket-toolbar">
            <p className="live-state" data-state={paused || error ? "paused" : "live"}>
              <span aria-hidden="true" /> {paused || error ? "Updates paused" : "Live kitchen"} ·{" "}
              {tickets.length} active
            </p>
            <button className="secondary" onClick={refresh} ref={refreshButton}>
              Refresh tickets
            </button>
          </div>
          {!tickets.length && !error && (
            <div className="order-panel ticket-empty">
              <ChefHat size={27} aria-hidden="true" />
              <h2>No active tickets</h2>
              <p>Guest and waiter orders will appear here.</p>
            </div>
          )}
          <div className="ticket-board" ref={layout}>
            {lanes.map((lane) => {
              const rows = tickets.filter((ticket) => ticket.status === lane.status);
              return (
                <section
                  className="ticket-lane"
                  key={lane.status}
                  data-status={lane.status}
                  aria-label={lane.title}
                >
                  <h2>
                    {lane.title} <span>{rows.length}</span>
                  </h2>
                  {rows.length === 0 && <p className="ticket-lane-empty">No tickets</p>}
                  {rows.map((ticket) => (
                    <TicketCard
                      key={ticket.id}
                      ticket={ticket}
                      updateEstimate={() => setDialog(ticketEstimate(ticket, branch, refresh))}
                      correct={
                        corrections
                          ? (line) => setDialog(ticketCorrection(ticket, line, branch, refresh))
                          : undefined
                      }
                      action={
                        <button
                          disabled={!!busy}
                          onClick={(event) => {
                            if (event.currentTarget.matches(":focus-visible"))
                              focusTicket.current = ticket.id;
                            void advance(ticket, lane.next);
                          }}
                        >
                          {busy === ticket.id ? "Updating…" : lane.action}{" "}
                          <ArrowRight size={16} aria-hidden="true" />
                        </button>
                      }
                    />
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(undefined)} />}
    </div>
  );
}
