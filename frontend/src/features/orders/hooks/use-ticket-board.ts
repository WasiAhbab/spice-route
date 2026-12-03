"use client";

import { useRef, useState } from "react";
import { request } from "@/lib/api";
import { publishLiveUpdate, useLiveResource } from "@/hooks/use-live-resource";
import { statusLabel, type Ticket } from "../order-model";

export type TicketView = "kitchen" | "history" | "service";

export function useTicketBoard(branch: string, view: TicketView) {
  const topic = `orders:${branch}`;
  const live = useLiveResource<Ticket[]>(branch ? `/orders/branches/${branch}/${view}` : null, {
    interval: view === "history" ? 10_000 : 3_000,
    topic,
  });
  const [busy, setBusy] = useState<string>();
  const [actionError, setActionError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const running = useRef(false);
  const tickets = live.data ?? [];

  async function change(ticket: Ticket, action: () => Promise<void>, message: string) {
    if (running.current) return;
    running.current = true;
    setBusy(ticket.id);
    setActionError("");
    setAnnouncement("");
    try {
      await action();
      setAnnouncement(message);
      publishLiveUpdate(topic);
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : "Could not update this ticket.");
      live.refresh();
    } finally {
      running.current = false;
      setBusy(undefined);
    }
  }

  function advance(ticket: Ticket, status: string) {
    return change(
      ticket,
      async () => {
        await request(`/orders/${ticket.id}/status`, undefined, "PATCH", { status });
        live.update((rows) =>
          status === "SERVED" && view !== "history"
            ? rows.filter((row) => row.id !== ticket.id)
            : rows.map((row) => (row.id === ticket.id ? { ...row, status } : row)),
        );
        publishLiveUpdate("order-receipts");
      },
      `Order ${ticket.order_token} marked ${statusLabel(status).toLowerCase()}.`,
    );
  }

  function claim(ticket: Ticket, waiterId: string) {
    return change(
      ticket,
      async () => {
        await request(`/orders/${ticket.id}/service-waiter`, undefined, "PATCH", { waiterId });
        live.update((rows) =>
          rows.map((row) =>
            row.id === ticket.id
              ? { ...row, service_waiter_id: waiterId, waiter_name: null, waiter_active: true }
              : row,
          ),
        );
      },
      `You claimed order ${ticket.order_token}.`,
    );
  }

  function refresh() {
    setActionError("");
    live.refresh();
  }

  return { ...live, tickets, actionError, announcement, busy, advance, claim, refresh };
}
