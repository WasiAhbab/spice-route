"use client";

import { useId, useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  Check,
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  RotateCcw,
  Smartphone,
  Star,
} from "lucide-react";
import { ReviewRating } from "@/features/orders/components/review-rating";

const views = [
  { id: "guest", label: "Guest", Icon: Smartphone },
  { id: "kitchen", label: "Kitchen", Icon: ChefHat },
  { id: "owner", label: "Owner", Icon: LayoutDashboard },
] as const;

const stages = [
  { label: "Received", action: "Accept order" },
  { label: "Accepted", action: "Start preparing" },
  { label: "Preparing", action: "Mark ready" },
  { label: "Ready", action: "Mark served" },
  { label: "Served", action: "Reset ticket" },
];

type View = (typeof views)[number]["id"];
type SampleReview = { rating: number; comment: string };

export function ServicePreview() {
  const id = useId();
  const [view, setView] = useState<View>("guest");
  const [stage, setStage] = useState(0);
  const [rating, setRating] = useState<number>();
  const [comment, setComment] = useState("");
  const [review, setReview] = useState<SampleReview>();
  const served = stage === stages.length - 1;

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
    <div className="service-preview" data-reveal>
      <div className="service-preview-top">
        <span>
          <span className="service-preview-online" /> Sample restaurant
        </span>
        <span>Table 04</span>
      </div>
      <div className="service-preview-tabs" role="tablist" aria-label="Demo views">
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
              <p>Switch to the Owner view to see your sample review.</p>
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
                Send sample feedback <ArrowRight size={16} aria-hidden="true" />
              </button>
            </form>
          )}
        </section>

        <section
          role="tabpanel"
          aria-labelledby={`${id}-kitchen-tab`}
          id={`${id}-kitchen-panel`}
          hidden={view !== "kitchen"}
          tabIndex={0}
        >
          <h3>Kitchen ticket</h3>
          <div className="service-preview-ticket">
            <div>
              <ClipboardList size={20} aria-hidden="true" />
              <strong>Order 024</strong>
              <span className="service-preview-status" role="status">
                {stages[stage].label}
              </span>
            </div>
            <ul>
              <li>
                <span>Chicken biryani</span>
                <strong>× 2</strong>
              </li>
              <li>
                <span>House lime soda</span>
                <strong>× 2</strong>
              </li>
            </ul>
          </div>
          <ol className="service-preview-stages" aria-label="Order progress">
            {stages.map(({ label }, index) => (
              <li
                key={label}
                aria-current={index === stage ? "step" : undefined}
                data-complete={index <= stage}
              >
                {label}
              </li>
            ))}
          </ol>
          <button
            type="button"
            className={served ? "marketing-outline" : "marketing-button"}
            onClick={() => setStage((current) => (current + 1) % stages.length)}
          >
            {stages[stage].action}
            {served ? (
              <RotateCcw size={16} aria-hidden="true" />
            ) : (
              <ArrowRight size={16} aria-hidden="true" />
            )}
          </button>
        </section>

        <section
          role="tabpanel"
          aria-labelledby={`${id}-owner-tab`}
          id={`${id}-owner-panel`}
          hidden={view !== "owner"}
          tabIndex={0}
        >
          <h3>Shift overview</h3>
          <dl className="service-preview-metrics">
            <div>
              <dt>Orders served</dt>
              <dd>{served ? 1 : 0}</dd>
            </div>
            <div>
              <dt>Guest reviews</dt>
              <dd>{review ? 1 : 0}</dd>
            </div>
          </dl>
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
              <p>Send a sample review in the Guest view to see it here.</p>
            )}
          </div>
        </section>
      </div>
      <p className="service-preview-footer">Demo only. Your input stays on this page.</p>
    </div>
  );
}
