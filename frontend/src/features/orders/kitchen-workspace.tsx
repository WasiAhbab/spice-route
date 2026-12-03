"use client";

import { useWorkspace } from "@/features/dashboard/hooks/workspace-context";
import { TicketBoard } from "./components/ticket-board";
import "./order.css";

export function KitchenWorkspace() {
  const { overview, branch, chooseBranch, session } = useWorkspace();
  return (
    <section>
      <label className="ticket-branch">
        Branch
        <select value={branch} onChange={(event) => chooseBranch(event.target.value)}>
          {!overview.branches.length && <option value="">No branches available</option>}
          {overview.branches.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {branch && (
        <p className="order-muted">
          Accept an incoming order to send it to the service queue. Waiters can claim it, or you can
          assign it here. Mark it ready when the kitchen finishes.
        </p>
      )}
      <TicketBoard
        key={branch}
        branch={branch}
        corrections={session?.role === "OWNER" || session?.role === "MANAGER"}
      />
    </section>
  );
}
