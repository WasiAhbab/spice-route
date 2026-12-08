"use client";

import { useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  LockKeyhole,
  MessageCircle,
  ReceiptText,
} from "lucide-react";
import {
  GuestContactFields,
  useGuestContact,
} from "@/features/feedback/components/guest-contact-fields";
import { request } from "@/lib/api";
import { useLiveResource } from "@/hooks/use-live-resource";
import { ReviewRating } from "./components/review-rating";
import "./order.css";
import "./styles/order-review-form.css";

type Info = {
  orderToken: string;
  restaurant: string;
  branch: string;
  status: string;
  reviewed: boolean;
  waiterName?: string;
  collectContact: boolean;
  items?: { id: string; name: string; reviewable?: boolean }[];
};

const questions = [
  { key: "overall", label: "How was your visit overall?" },
  { key: "food", label: "How did the food taste?" },
  { key: "environment", label: "How was the atmosphere?" },
  { key: "staff", label: "How did the team look after you?" },
] as const;

type RatingKey = (typeof questions)[number]["key"] | "waiter";

export function OrderFeedback() {
  const { token } = useParams<{ token: string }>();
  const live = useLiveResource<Info>(`/public/feedback/order/${token}`, {
    interval: 3_000,
    complete: (data) => data.reviewed || ["SERVED", "CANCELLED"].includes(data.status),
    topic: "order-receipts",
  });
  const info = live.data;
  const [ratings, setRatings] = useState<Partial<Record<RatingKey, number>>>({});
  const [dishItem, setDishItem] = useState("");
  const [dishRating, setDishRating] = useState(0);
  const [dishComment, setDishComment] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const contact = useGuestContact();

  function rate(key: RatingKey, value: number) {
    setRatings((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ratings.overall || busy || done) return;
    setError("");
    const details = info?.collectContact ? contact.validated() : {};
    if (!details) return;
    setBusy(true);
    try {
      await request(`/public/feedback/order/${token}`, undefined, "POST", {
        ...ratings,
        comment,
        ...(dishItem ? { dishItem, dishRating, dishComment } : {}),
        ...details,
      });
      setDone(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not send feedback. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const served = info?.status === "SERVED";

  return (
    <main className="order-page order-review-page">
      <section className="order-review-sheet" data-motion="enter">
        <header className="order-review-header spice-banner">
          <div className="order-review-venue">
            <span className="order-review-icon">
              <MessageCircle size={20} aria-hidden="true" />
            </span>
            <div>
              <p>{info?.restaurant ?? "Spice Route"}</p>
              {info?.branch && <small>{info.branch}</small>}
            </div>
          </div>
          <h1>How was your visit?</h1>
          {info && (
            <p className="order-review-reference">
              <ReceiptText size={15} aria-hidden="true" />
              <span>Order {info.orderToken}</span>
            </p>
          )}
        </header>
        {live.error && (
          <div className="error order-review-state" role="alert">
            {live.error}{" "}
            <button className="secondary" onClick={live.refresh}>
              Retry
            </button>
          </div>
        )}
        {live.loading && (
          <p className="order-review-state" role="status">
            Loading your order…
          </p>
        )}
        {info &&
          (info.reviewed || done ? (
            <div
              className="order-review-state order-review-confirmation"
              role="status"
              data-motion="enter"
            >
              <CheckCircle2 size={28} aria-hidden="true" />
              <div>
                <h2>Thanks for sharing.</h2>
                <p>Your feedback has been sent to the restaurant.</p>
              </div>
            </div>
          ) : served ? (
            <form className="order-review-form" data-tutorial="guest-review" onSubmit={submit}>
              <p className="order-review-private">
                <LockKeyhole size={16} aria-hidden="true" />
                <span>
                  {info.collectContact
                    ? "You can stay anonymous. Only the overall rating is required."
                    : "Your feedback is anonymous. Only the overall rating is required."}
                </span>
              </p>
              {questions.map(({ key, label }) => (
                <ReviewRating
                  key={key}
                  name={key}
                  question={label}
                  value={ratings[key]}
                  required={key === "overall"}
                  disabled={busy}
                  onChange={(value) => rate(key, value)}
                />
              ))}
              {info.waiterName && (
                <ReviewRating
                  name="waiter"
                  question={`How was the service from ${info.waiterName}?`}
                  value={ratings.waiter}
                  disabled={busy}
                  onChange={(value) => rate("waiter", value)}
                />
              )}
              {!!info.items?.some((item) => item.reviewable) && (
                <fieldset className="order-review-contact">
                  <legend>Rate a dish · Optional</legend>
                  <label>
                    Choose a dish
                    <select
                      value={dishItem}
                      disabled={busy}
                      onChange={(event) => {
                        setDishItem(event.target.value);
                        setDishRating(0);
                        setDishComment("");
                      }}
                    >
                      <option value="">Choose from your order</option>
                      {info.items
                        .filter((item) => item.reviewable)
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {dishItem && (
                    <>
                      <ReviewRating
                        name="dish"
                        question="How was this dish?"
                        value={dishRating}
                        disabled={busy}
                        onChange={setDishRating}
                      />
                      <label>
                        A note about the dish
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={dishComment}
                          disabled={busy}
                          onChange={(event) => setDishComment(event.target.value)}
                        />
                      </label>
                    </>
                  )}
                </fieldset>
              )}
              <div className="order-review-comment">
                <div className="order-review-comment-heading">
                  <label htmlFor="feedback-comment">Anything you’d like us to know?</label>
                  <span id="feedback-comment-help">Optional</span>
                </div>
                <textarea
                  id="feedback-comment"
                  aria-describedby="feedback-comment-help"
                  maxLength={1000}
                  rows={4}
                  disabled={busy}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="What stood out, or what could we do better?"
                />
              </div>
              {info.collectContact && (
                <fieldset className="order-review-contact" aria-describedby="review-contact-help">
                  <legend>Contact details</legend>
                  <p id="review-contact-help">
                    Share your details if you’d like the restaurant to be able to follow up.
                  </p>
                  <GuestContactFields contact={contact} language="en" busy={busy} />
                </fieldset>
              )}
              {error && (
                <p className="order-review-error" role="alert">
                  {error}
                </p>
              )}
              <button
                className="order-review-submit"
                type="submit"
                disabled={busy || !ratings.overall || (!!dishItem && !dishRating)}
              >
                {busy ? "Sending…" : "Send feedback"} <ArrowRight size={17} aria-hidden="true" />
              </button>
            </form>
          ) : (
            <div className="order-review-state" role="status">
              <Clock3 size={20} aria-hidden="true" />
              <p>
                {info.status === "CANCELLED"
                  ? "This order was canceled."
                  : "You can leave feedback once your order has been served."}
              </p>
            </div>
          ))}
      </section>
    </main>
  );
}
