"use client";

import { useWorkspace } from "@/features/dashboard/hooks/workspace-context";
import { ChefHat } from "lucide-react";
import { WorkspaceIntro } from "@/features/dashboard/components/workspace-intro";
import { TicketBoard } from "./components/ticket-board";
import "./order.css";

export function KitchenWorkspace() {
  const { overview, branch, chooseBranch, session } = useWorkspace();
  return (
    <section className="kitchen-workspace">
      <WorkspaceIntro
        title="Kitchen pass"
        description="Accept incoming orders, assign waiters, and mark dishes ready as they leave the kitchen."
        icon={ChefHat}
        tone="clay"
      >
        <label className="ticket-branch kitchen-branch">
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
      </WorkspaceIntro>
      <TicketBoard
        key={branch}
        branch={branch}
        corrections={session?.role === "OWNER" || session?.role === "MANAGER"}
      />
    </section>
  );
}
