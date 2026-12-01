import { CheckCircle2, Clock3 } from "lucide-react";
import "../styles/order-arrival.css";

export type ServiceEstimate = {
  server_time: string;
  earliest_at: string | null;
  latest_at: string | null;
  served_at: string | null;
};

const serviceTime = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  hour: "numeric",
  minute: "2-digit",
});

export function OrderArrival({
  estimate,
  stale,
}: {
  estimate?: ServiceEstimate | null;
  stale: boolean;
}) {
  if (!estimate) return null;
  if (estimate.served_at) {
    return (
      <div className="order-arrival" data-state="served">
        <CheckCircle2 size={24} aria-hidden="true" />
        <div>
          <small>Served at</small>
          <strong>
            <time dateTime={estimate.served_at}>
              {serviceTime.format(new Date(estimate.served_at))}
            </time>
          </strong>
        </div>
      </div>
    );
  }
  if (!estimate.earliest_at || !estimate.latest_at) return null;

  const now = Date.parse(estimate.server_time);
  const minutes = (timestamp: string) => Math.ceil((Date.parse(timestamp) - now) / 60_000);
  const earliest = Math.max(0, minutes(estimate.earliest_at));
  const latest = minutes(estimate.latest_at);
  const delayed = latest <= 0;
  const range =
    earliest > 0 && earliest < latest ? `${earliest}–${latest} min` : `Up to ${latest} min`;

  return (
    <div className="order-arrival" data-state={delayed || stale ? "waiting" : "active"}>
      <Clock3 size={24} aria-hidden="true" />
      <div>
        <small>{stale ? "Last estimate from the kitchen" : "Estimated time to your table"}</small>
        <strong role="status">{delayed ? "Taking longer than expected" : range}</strong>
        <p>
          {stale
            ? "The estimate will refresh when updates resume."
            : delayed
              ? "We’ll show the next kitchen update here. You can also check with your waiter."
              : "This updates as the kitchen works on your order."}
        </p>
      </div>
    </div>
  );
}
