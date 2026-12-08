"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { ArrowRight, Check, LayoutDashboard, RotateCcw, Smartphone, Star } from "lucide-react";
import { ReviewRating } from "@/features/orders/components/review-rating";

const views = [
  { id: "guest", label: "Guest", Icon: Smartphone },
  { id: "owner", label: "Owner", Icon: LayoutDashboard },
] as const;

type View = (typeof views)[number]["id"];
type SampleReview = { rating: number; comment: string };

export function ServicePreview() {
  const id = useId();
  const [view, setView] = useState<View>("guest");
  const [rating, setRating] = useState<number>();
  const [comment, setComment] = useState("");
  const [review, setReview] = useState<SampleReview>();

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
        next = (index + views.length - 1) % views.length;
        break;
      case "ArrowRight":
        next = (index + 1) % views.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = views.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const tab = views[next].id;
    setView(tab);
    document.getElementById(`${id}-${tab}-tab`)?.focus();
  }

  return (
    <div className="service-preview">
      <div className="service-preview-top">
        <span>
          <span className="service-preview-online" /> Practice review
        </span>
      </div>
      <div className="service-preview-tabs" role="tablist" aria-label="Review views">
        {views.map(({ id: tab, label, Icon }, index) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`${id}-${tab}-tab`}
            aria-selected={view === tab}
            aria-controls={`${id}-${tab}-panel`}
            tabIndex={view === tab ? 0 : -1}
            onClick={() => setView(tab)}
            onKeyDown={(event) => navigateTabs(event, index)}
          >
            <Icon size={16} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      <div className="service-preview-body">
        <section
          role="tabpanel"
          aria-labelledby={`${id}-guest-tab`}
          id={`${id}-guest-panel`}
          hidden={view !== "guest"}
          tabIndex={0}
        >
          {review ? (
            <div className="service-preview-thanks" role="status">
              <span>
                <Check size={26} aria-hidden="true" />
              </span>
              <h3>Thanks for sharing.</h3>
              <p>Switch to the Owner view to see your practice review.</p>
              <button
                type="button"
                className="marketing-outline"
                onClick={() => {
                  setReview(undefined);
                  setRating(undefined);
                  setComment("");
                  document.getElementById(`${id}-guest-panel`)?.focus();
                }}
              >
                <RotateCcw size={15} aria-hidden="true" /> Try again
              </button>
            </div>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (rating === undefined) return;
                setReview({ rating, comment: comment.trim() });
                document.getElementById(`${id}-guest-panel`)?.focus();
              }}
            >
              <h3>How was your visit?</h3>
              <ReviewRating
                name={`${id}-overall`}
                question="Overall experience"
                value={rating}
                onChange={setRating}
                required
              />
              <label>
                Tell us more (optional)
                <textarea
                  rows={2}
                  maxLength={2000}
                  placeholder="What stood out?"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                />
              </label>
              <button type="submit" className="marketing-button" disabled={rating === undefined}>
                Send practice review <ArrowRight size={16} aria-hidden="true" />
              </button>
            </form>
          )}
        </section>

        <section
          role="tabpanel"
          aria-labelledby={`${id}-owner-tab`}
          id={`${id}-owner-panel`}
          hidden={view !== "owner"}
          tabIndex={0}
        >
          <h3>Guest feedback</h3>
          <div className="service-preview-review">
            <h4>Latest guest feedback</h4>
            {review ? (
              <>
                <p className="service-preview-rating">
                  <Star size={17} aria-hidden="true" /> {review.rating} out of 5
                </p>
                {review.comment && <p className="service-preview-comment">{review.comment}</p>}
              </>
            ) : (
              <p>Send a practice review in the Guest view to see it here.</p>
            )}
          </div>
        </section>
      </div>
      <p className="service-preview-footer">Your review stays on this page.</p>
    </div>
  );
}
