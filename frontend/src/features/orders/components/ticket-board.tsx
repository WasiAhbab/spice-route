"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutMotion } from "@/components/motion/use-layout-motion";
import { publishLiveUpdate } from "@/hooks/use-live-resource";
import { ApiError, request } from "@/lib/api";
import {
  ArrowRight,
  ChefHat,
  CircleMinus,
  ClipboardCheck,
  ConciergeBell,
  Hourglass,
  MessageSquare,
  ReceiptText,
  RefreshCw,
  Timer,
  UserRound,
  XCircle,
} from "lucide-react";
import { useTicketBoard, type TicketView } from "../hooks/use-ticket-board";
import { money, statusLabel, tableName, type Ticket, type TicketLine } from "../order-model";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { TicketLineDetails } from "./ticket-line-details";
import { ticketCorrection } from "./ticket-correction";
import { ticketEstimate } from "./ticket-estimate";
import "../styles/ticket-board.css";

const lanes = [
  {
    status: "NEW",
    title: "Incoming",
    next: "ACCEPTED",
    action: "Accept order",
    Icon: ReceiptText,
    empty: "Waiting for new orders.",
  },
  {
    status: "ACCEPTED",
    title: "Accepted",
    next: "PREPARING",
    action: "Start preparing",
    Icon: ClipboardCheck,
    empty: "Accepted orders queue here.",
  },
  {
    status: "PREPARING",
    title: "Preparing",
    next: "READY",
    action: "Mark ready",
    Icon: ChefHat,
    empty: "No dishes are in preparation.",
  },
  {
    status: "READY",
    title: "Ready to serve",
    next: "SERVED",
    action: "Mark served",
    Icon: ConciergeBell,
    empty: "Nothing is ready for the floor.",
  },
] as const;

const serviceLanes = [
  {
    statuses: ["READY"],
    status: "READY",
    title: "Ready to serve",
    empty: "Nothing is ready for delivery yet.",
  },
  {
    statuses: ["ACCEPTED", "PREPARING"],
    status: "PREPARING",
    title: "Confirmed orders",
    empty: "Accepted orders appear here while the kitchen works.",
  },
  {
    statuses: ["NEW"],
    status: "NEW",
    title: "Awaiting confirmation",
    empty: "Orders you enter appear here until accepted.",
  },
];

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
  assign,
  waiterId,
  receipt,
}: {
  ticket: Ticket;
  action?: ReactNode;
  correct?: (line?: TicketLine) => void;
  updateEstimate?: () => void;
  assign?: () => void;
  waiterId?: string;
  receipt?: boolean;
}) {
  const age = Math.max(0, Math.floor((Date.now() - Date.parse(ticket.created_at)) / 60_000));
  const serviceLabel =
    ticket.status === "SERVED"
      ? ticket.waiter_name && `Served by ${ticket.waiter_name}`
      : ticket.status === "CANCELLED"
        ? null
        : ticket.service_waiter_id === waiterId && waiterId
          ? "Assigned to you"
          : ticket.waiter_active === false || !ticket.waiter_name
            ? ticket.status === "NEW"
              ? "Unassigned"
              : "Available to claim"
            : `Assigned to ${ticket.waiter_name}`;
  return (
    <article className="ticket-card" data-motion-id={ticket.id}>
      <div className="ticket-heading">
        <div>
          <strong>{ticket.order_token}</strong>
          <small>
            {ticket.table_label ? tableName(ticket.table_label) : "Counter order"} ·{" "}
            {ticket.source === "QR" ? "Guest QR" : "Staff"} ·{" "}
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
      {serviceLabel && (
        <p className="ticket-assignee">
          <UserRound size={14} aria-hidden="true" />
          {serviceLabel}
        </p>
      )}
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
                <CircleMinus size={14} aria-hidden="true" /> Void
              </button>
            )}
          </li>
        ))}
      </ul>
      {ticket.customer_note && (
        <p className="ticket-note">
          <MessageSquare size={15} aria-hidden="true" />
          <span>{ticket.customer_note}</span>
        </p>
      )}
      {action ?? <strong>{money(ticket.subtotal)}</strong>}
      {(assign || updateEstimate || (correct && ticket.status !== "READY")) && (
        <div className="ticket-secondary-actions">
          {assign && (
            <button type="button" className="secondary" onClick={assign}>
              <UserRound size={14} aria-hidden="true" />
              {ticket.waiter_name ? "Change waiter" : "Assign waiter"}
            </button>
          )}
          {updateEstimate && (
            <button type="button" className="secondary" onClick={updateEstimate}>
              <Timer size={15} aria-hidden="true" />
              {ticket.service_estimate_at ? "Edit guest wait" : "Update guest wait"}
            </button>
          )}
          {correct && ticket.status !== "READY" && (
            <button type="button" className="secondary ticket-cancel" onClick={() => correct()}>
              <XCircle size={14} aria-hidden="true" /> Cancel ticket
            </button>
          )}
        </div>
      )}
      {receipt && ticket.public_token && (
        <Link
          className="route-button-link ticket-receipt-link"
          href={`/order/${ticket.public_token}`}
        >
          <ReceiptText size={16} aria-hidden="true" /> Guest receipt
        </Link>
      )}
    </article>
  );
}

export function TicketBoard({
  branch,
  view = "kitchen",
  corrections = false,
  waiterId,
  onReadyCount,
}: {
  branch: string;
  corrections?: boolean;
  view?: TicketView;
  waiterId?: string;
  onReadyCount?: (count: number) => void;
}) {
  const router = useRouter();
  const {
    tickets,
    loading,
    error,
    actionError,
    announcement,
    paused,
    busy,
    advance,
    claim,
    refresh,
  } = useTicketBoard(branch, view);
  const [dialog, setDialog] = useState<DialogSpec>();
  const [assignmentError, setAssignmentError] = useState("");
  const layout = useLayoutMotion(
    tickets
      .map((ticket) => `${ticket.id}:${ticket.status}:${ticket.service_waiter_id ?? ""}`)
      .join("|"),
  );
  const issue = actionError || assignmentError || error;
  const focusTicket = useRef<string>(undefined);
  const refreshButton = useRef<HTMLButtonElement>(null);
  const settingAssignment = useRef(false);
  const assignmentField = useId();
  const readyCount = tickets.filter((ticket) => ticket.status === "READY").length;

  useEffect(() => {
    onReadyCount?.(readyCount);
  }, [onReadyCount, readyCount]);

  async function openAssignment(ticket: Ticket) {
    if (settingAssignment.current) return;
    settingAssignment.current = true;
    setAssignmentError("");
    try {
      const waiters = await request<{ id: string; name: string }[]>(
        `/orders/branches/${branch}/waiters`,
      );
      setDialog({
        title: `Assign waiter · ${ticket.order_token}`,
        description:
          "Choose who will take this order to the guest, or return it to the shared service queue.",
        submitLabel: "Save assignment",
        fields: (
          <div className="ticket-assignment-field">
            <label htmlFor={assignmentField}>Waiter</label>
            <select
              id={assignmentField}
              name="waiter"
              defaultValue={
                waiters.some((waiter) => waiter.id === ticket.service_waiter_id)
                  ? (ticket.service_waiter_id ?? "")
                  : ""
              }
            >
              <option value="">Shared service queue</option>
              {waiters.map((waiter) => (
                <option key={waiter.id} value={waiter.id}>
                  {waiter.name}
                </option>
              ))}
            </select>
          </div>
        ),
        submit: async (form) => {
          await request(`/orders/${ticket.id}/service-waiter`, undefined, "PATCH", {
            waiterId: form.get("waiter") || null,
          });
          publishLiveUpdate(`orders:${branch}`);
        },
      });
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        router.replace("/login");
        return;
      }
      setAssignmentError(failure instanceof Error ? failure.message : "Could not load waiters.");
    } finally {
      settingAssignment.current = false;
    }
  }

  function rememberFocus(element: HTMLButtonElement, ticket: Ticket) {
    if (element.matches(":focus-visible")) focusTicket.current = ticket.id;
  }

  function serviceAction(ticket: Ticket) {
    const mine = ticket.service_waiter_id === waiterId;
    if (ticket.status === "NEW")
      return <p className="ticket-service-note">Waiting for the kitchen to accept.</p>;
    if (waiterId && !mine) {
      return (
        <button
          type="button"
          data-ticket-primary
          disabled={!!busy}
          onClick={(event) => {
            rememberFocus(event.currentTarget, ticket);
            void claim(ticket, waiterId);
          }}
        >
          {busy === ticket.id ? "Claiming…" : "Claim order"}{" "}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      );
    }
    if (ticket.status !== "READY") {
      return (
        <p className="ticket-service-note">
          {ticket.status === "PREPARING"
            ? "The kitchen is preparing this order."
            : "The kitchen has confirmed this order."}
        </p>
      );
    }
    return (
      <button
        type="button"
        data-ticket-primary
        disabled={!!busy}
        onClick={(event) => {
          rememberFocus(event.currentTarget, ticket);
          void advance(ticket, "SERVED");
        }}
      >
        {busy === ticket.id ? "Updating…" : "Mark served"}{" "}
        <ArrowRight size={16} aria-hidden="true" />
      </button>
    );
  }

  useEffect(() => {
    const id = focusTicket.current;
    if (busy || !id) return;
    focusTicket.current = undefined;
    const node = Array.from(
      layout.current?.querySelectorAll<HTMLElement>("[data-motion-id]") ?? [],
    ).find((card) => card.dataset.motionId === id);
    (
      node?.querySelector<HTMLButtonElement>("[data-ticket-primary]") ?? refreshButton.current
    )?.focus({ preventScroll: true });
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
          <button
            onClick={() => {
              setAssignmentError("");
              refresh();
            }}
          >
            Retry
          </button>
        </div>
      )}
      {view === "history" ? (
        tickets.length ? (
          <div className="ticket-history" ref={layout}>
            {tickets.map((ticket) => (
              <TicketCard key={ticket.id} ticket={ticket} waiterId={waiterId} receipt />
            ))}
          </div>
        ) : (
          <p className="order-panel">No recent orders for this branch.</p>
        )
      ) : view === "service" ? (
        <section className="waiter-service" aria-labelledby="waiter-service-title">
          <header className="order-panel waiter-service-intro">
            <ConciergeBell size={25} aria-hidden="true" />
            <div>
              <h2 id="waiter-service-title">Your service queue</h2>
              <p>
                Confirmed orders appear here automatically. Claim an available order and mark it
                served after delivery. Completed orders move to Recent.
              </p>
            </div>
          </header>
          <div className="ticket-toolbar">
            <p className="live-state" data-state={paused || error ? "paused" : "live"}>
              <span aria-hidden="true" /> {paused || error ? "Updates paused" : "Live service"} ·{" "}
              {readyCount} ready
            </p>
            <button type="button" className="secondary" onClick={refresh} ref={refreshButton}>
              Refresh orders
            </button>
          </div>
          <div className="ticket-board waiter-service-board" ref={layout}>
            {serviceLanes.map((lane) => {
              const rows = tickets.filter((ticket) => lane.statuses.includes(ticket.status));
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
                  {!rows.length && <p className="ticket-lane-empty">{lane.empty}</p>}
                  {rows.map((ticket) => (
                    <TicketCard
                      key={ticket.id}
                      ticket={ticket}
                      waiterId={waiterId}
                      action={serviceAction(ticket)}
                    />
                  ))}
                </section>
              );
            })}
          </div>
        </section>
      ) : (
        <>
          <div className="ticket-toolbar kitchen-ticket-toolbar">
            <p className="live-state" data-state={paused || error ? "paused" : "live"}>
              <span aria-hidden="true" /> {paused || error ? "Updates paused" : "Live kitchen"} ·{" "}
              {tickets.length} active
            </p>
            <button type="button" className="secondary" onClick={refresh} ref={refreshButton}>
              <RefreshCw size={15} aria-hidden="true" /> Refresh tickets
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
              const { Icon } = lane;
              return (
                <section
                  className="ticket-lane"
                  key={lane.status}
                  data-status={lane.status}
                  aria-label={lane.title}
                >
                  <h2>
                    <span className="ticket-lane-title">
                      <Icon size={17} aria-hidden="true" />
                      {lane.title}
                    </span>
                    <span className="ticket-lane-count">{rows.length}</span>
                  </h2>
                  {rows.length === 0 && (
                    <p className="ticket-lane-empty">
                      <Hourglass size={14} aria-hidden="true" />
                      {lane.empty}
                    </p>
                  )}
                  {rows.map((ticket) => (
                    <TicketCard
                      key={ticket.id}
                      ticket={ticket}
                      waiterId={waiterId}
                      assign={corrections ? () => void openAssignment(ticket) : undefined}
                      updateEstimate={() => setDialog(ticketEstimate(ticket, branch, refresh))}
                      correct={
                        corrections
                          ? (line) => setDialog(ticketCorrection(ticket, line, branch, refresh))
                          : undefined
                      }
                      action={
                        lane.next === "SERVED" &&
                        waiterId &&
                        ticket.service_waiter_id &&
                        ticket.service_waiter_id !== waiterId &&
                        ticket.waiter_active !== false ? (
                          <p className="ticket-service-note">
                            The assigned waiter can mark this order served.
                          </p>
                        ) : (
                          <button
                            type="button"
                            data-ticket-primary
                            data-tutorial="kitchen"
                            disabled={!!busy}
                            onClick={(event) => {
                              rememberFocus(event.currentTarget, ticket);
                              void advance(ticket, lane.next);
                            }}
                          >
                            {busy === ticket.id ? "Updating…" : lane.action}{" "}
                            <ArrowRight size={16} aria-hidden="true" />
                          </button>
                        )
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
