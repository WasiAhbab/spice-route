import { Check, ChefHat, ClipboardCheck, Clock3, ConciergeBell, X } from "lucide-react";
import { statusLabel } from "../order-model";
import "../styles/order-progress.css";

const steps = [
  { status: "NEW", label: "Received", Icon: Clock3, description: "Your order is with the team." },
  {
    status: "ACCEPTED",
    label: "Accepted",
    Icon: ClipboardCheck,
    description: "The kitchen has accepted your order.",
  },
  {
    status: "PREPARING",
    label: "Preparing",
    Icon: ChefHat,
    description: "The kitchen is preparing your items.",
  },
  {
    status: "READY",
    label: "Ready",
    Icon: ConciergeBell,
    description: "Your order is ready to serve.",
  },
  { status: "SERVED", label: "Served", Icon: Check, description: "Your order has been served." },
] as const;

export function OrderProgress({
  status,
  paused,
  stale,
}: {
  status: string;
  paused: boolean;
  stale: boolean;
}) {
  const index = steps.findIndex((step) => step.status === status);
  const current = steps[index];
  const canceled = status === "CANCELLED";
  const tracking = !!current && status !== "SERVED";
  return (
    <section className="receipt-progress" aria-label="Order progress">
      <div className="receipt-progress-header">
        <strong aria-live="polite">
          <span key={status} className="motion-ink">
            {canceled && <X size={17} aria-hidden="true" />}
            {current?.label ?? statusLabel(status)}
          </span>
        </strong>
        {tracking && (
          <small className="live-state" data-state={paused || stale ? "paused" : "live"}>
            <span aria-hidden="true" />
            {paused || stale ? "Updates paused" : "Live updates"}
          </small>
        )}
      </div>
      {current && (
        <ol className="receipt-steps">
          {steps.map(({ status: id, label, Icon }, step) => (
            <li
              key={id}
              data-step={step < index ? "done" : step === index ? "current" : "next"}
              aria-current={step === index ? "step" : undefined}
            >
              <span className="receipt-step-icon">
                {step < index ? <Check size={15} /> : <Icon size={15} />}
              </span>
              <span>{label}</span>
            </li>
          ))}
        </ol>
      )}
      <p>
        {canceled
          ? "Ask the restaurant team if you need help with this order."
          : current?.description}
      </p>
    </section>
  );
}
