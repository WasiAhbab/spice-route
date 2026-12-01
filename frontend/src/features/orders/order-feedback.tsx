"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import { request } from "@/lib/api";
import { useLiveResource } from "@/hooks/use-live-resource";
import "./order.css";
type Info = {
  orderToken: string;
  restaurant: string;
  branch: string;
  status: string;
  reviewed: boolean;
  waiterName?: string;
  items: { name: string; quantity: number; price: number }[];
};
const fields = [
  { key: "food", label: "Food taste" },
  { key: "environment", label: "Restaurant environment" },
  { key: "staff", label: "Staff behavior" },
  { key: "overall", label: "Overall" },
] as const;
export function OrderFeedback() {
  const { token } = useParams<{ token: string }>();
  const live = useLiveResource<Info>(`/public/feedback/order/${token}`, {
    interval: 3_000,
    complete: (data) => data.reviewed || ["READY", "SERVED", "CANCELLED"].includes(data.status),
    topic: "order-receipts",
  });
  const info = live.data;
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (busy || done) return;
    setBusy(true);
    setError("");
    try {
      await request(`/public/feedback/order/${token}`, undefined, "POST", {
        food: ratings.food,
        environment: ratings.environment,
        staff: ratings.staff,
        overall: ratings.overall,
        waiter: ratings.waiter,
        comment,
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send feedback");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="order-page">
      <section className="order-slip" data-motion="enter">
        <p className="order-muted">SPICE ROUTE · YOUR FEEDBACK</p>
        <h1>How was your visit?</h1>
        {live.error && (
          <div className="error" role="alert">
            {live.error}
            <button onClick={live.refresh}>Retry</button>
          </div>
        )}
        {error && (
          <p className="waiter-error" role="alert">
            {error}
          </p>
        )}
        {live.loading ? (
          <p>Loading your order…</p>
        ) : (
          info && (
            <>
              <p>
                {info.restaurant} · {info.branch}
              </p>
              <p className="order-muted">Order {info.orderToken}</p>
              {info.reviewed || done ? (
                <div className="order-panel" data-motion="enter" role="status">
                  <h2>Thank you for sharing.</h2>
                  <p>Your feedback has been recorded without contact details.</p>
                </div>
              ) : info.status !== "SERVED" && info.status !== "READY" ? (
                <p className="order-panel" role="status">
                  {info.status === "CANCELLED"
                    ? "This order was canceled."
                    : "Feedback will open here when your order is ready."}
                </p>
              ) : (
                <div data-motion="enter">
                  <p className="order-muted">
                    Your response is anonymous and optional. We use it to improve the restaurant
                    experience.
                  </p>
                  {fields.map((f) => (
                    <fieldset key={f.key} style={{ border: 0, padding: 0, margin: "20px 0" }}>
                      <legend>{f.label}</legend>
                      <div className="order-stars">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            aria-label={`${n} out of 5 for ${f.label}`}
                            aria-pressed={ratings[f.key] === n}
                            onClick={() => setRatings({ ...ratings, [f.key]: n })}
                          >
                            {["😞", "🙁", "😐", "🙂", "🤩"][n - 1]}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                  {info.waiterName && (
                    <fieldset style={{ border: 0, padding: 0, margin: "20px 0" }}>
                      <legend>
                        Waiter experience · {info.waiterName}{" "}
                        <span className="order-muted">Optional</span>
                      </legend>
                      <div className="order-stars">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            aria-label={`${n} out of 5 for waiter experience`}
                            aria-pressed={ratings.waiter === n}
                            onClick={() => setRatings({ ...ratings, waiter: n })}
                          >
                            {["😞", "🙁", "😐", "🙂", "🤩"][n - 1]}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <label htmlFor="feedback-comment">
                    Anything else? <span className="order-muted">Optional</span>
                  </label>
                  <textarea
                    id="feedback-comment"
                    maxLength={1000}
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share a helpful detail"
                  />
                  <button disabled={busy || !ratings.overall} onClick={submit}>
                    {busy ? "Sending…" : "Send feedback"}
                  </button>
                </div>
              )}
            </>
          )
        )}
      </section>
    </main>
  );
}
