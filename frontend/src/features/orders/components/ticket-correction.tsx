import type { DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";
import { publishLiveUpdate } from "@/hooks/use-live-resource";
import type { Ticket, TicketLine } from "../order-model";

export function ticketCorrection(
  ticket: Ticket,
  line: TicketLine | undefined,
  branch: string,
  changed: () => void,
): DialogSpec {
  return {
    title: line ? `Void ${line.name}?` : `Cancel ${ticket.order_token}?`,
    description: line
      ? "The item will be removed from the check. The kitchen can still see the correction."
      : "The ticket will be removed from the kitchen queue and excluded from its check.",
    submitLabel: line ? "Void item" : "Cancel ticket",
    destructive: true,
    fields: (
      <label>
        Reason
        <textarea name="reason" required maxLength={180} rows={3} />
      </label>
    ),
    submit: async (form) => {
      const reason = String(form.get("reason") ?? "").trim();
      if (!reason) throw new Error("Enter a reason for the correction.");
      const path = `/orders/${ticket.id}`;
      if (line?.id) await request(`${path}/items/${line.id}/void`, undefined, "PATCH", { reason });
      else await request(path + "/status", undefined, "PATCH", { status: "CANCELLED", reason });
      changed();
      publishLiveUpdate(`orders:${branch}`);
      publishLiveUpdate("order-receipts");
    },
  };
}
