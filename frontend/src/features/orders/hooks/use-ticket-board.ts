"use client";

import { useRef, useState } from "react";
import { request } from "@/lib/api";
import { publishLiveUpdate, useLiveResource } from "@/hooks/use-live-resource";
import { statusLabel, type Ticket } from "../order-model";

type Pending = { id: string; status: string };

export function useTicketBoard(branch: string, view: "kitchen" | "history") {
  const topic = `orders:${branch}`;
  const live = useLiveResource<Ticket[]>(branch ? `/orders/branches/${branch}/${view}` : null, {
    interval: view === "kitchen" ? 3_000 : 10_000,
    topic,
  });
  const [pending, setPending] = useState<Pending>();
  const [actionError, setActionError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const running = useRef(false);
  const tickets = (live.data ?? [])
    .map((ticket) => (ticket.id === pending?.id ? { ...ticket, status: pending.status } : ticket))
    .filter((ticket) => view === "history" || ticket.status !== "SERVED");

  async function advance(ticket: Ticket, status: string) {
    if (running.current) return;
    running.current = true;
    setPending({ id: ticket.id, status });
    setActionError("");
    setAnnouncement("");
    try {
      await request(`/orders/${ticket.id}/status`, undefined, "PATCH", { status });
      live.update((rows) =>
        status === "SERVED" && view === "kitchen"
          ? rows.filter((row) => row.id !== ticket.id)
          : rows.map((row) => (row.id === ticket.id ? { ...row, status } : row)),
      );
      setAnnouncement(`Order ${ticket.order_token} marked ${statusLabel(status).toLowerCase()}.`);
      publishLiveUpdate(topic);
      publishLiveUpdate("order-receipts");
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : "Could not update this ticket.");
      live.refresh();
    } finally {
      running.current = false;
      setPending(undefined);
    }
  }

  function refresh() {
    setActionError("");
    live.refresh();
  }

  return { ...live, tickets, actionError, announcement, busy: pending?.id, advance, refresh };
}
