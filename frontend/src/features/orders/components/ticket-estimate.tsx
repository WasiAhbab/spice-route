import type { DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { publishLiveUpdate } from "@/hooks/use-live-resource";
import { request } from "@/lib/api";
import type { Ticket } from "../order-model";

export function ticketEstimate(ticket: Ticket, branch: string, changed: () => void): DialogSpec {
  return {
    title: `Update wait · ${ticket.order_token}`,
    description:
      "Set the remaining time until the guest is served. Leave it blank to use the automatic estimate. The next kitchen status resets a manual estimate.",
    submitLabel: "Update guest estimate",
    fields: (
      <label>
        Minutes from now
        <input
          name="minutes"
          type="number"
          min="1"
          max="180"
          step="1"
          inputMode="numeric"
          placeholder="Automatic"
        />
      </label>
    ),
    submit: async (form) => {
      const minutes = String(form.get("minutes") ?? "").trim();
      await request(`/orders/${ticket.id}/estimate`, undefined, "PATCH", {
        minutes: minutes ? Number(minutes) : null,
      });
      changed();
      publishLiveUpdate(`orders:${branch}`);
      publishLiveUpdate("order-receipts");
    },
  };
}
