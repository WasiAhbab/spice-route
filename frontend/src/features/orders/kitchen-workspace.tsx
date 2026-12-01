"use client";

import { useWorkspace } from "@/features/dashboard/hooks/workspace-context";
import { TicketBoard } from "./components/ticket-board";
import "./order.css";

export function KitchenWorkspace() {
  const { overview, branch, chooseBranch } = useWorkspace();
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
      <TicketBoard key={branch} branch={branch} />
    </section>
  );
}
