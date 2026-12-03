import { ChevronDown, Star } from "lucide-react";

export type WaiterPerformance = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  delivered_orders: number;
  reviews_received: number;
  reviews_reviewed: number;
  average_rating: number | null;
  feedback_count: number;
  rating_1: number;
  rating_2: number;
  rating_3: number;
  rating_4: number;
  rating_5: number;
};

const number = new Intl.NumberFormat("en");
const rating = new Intl.NumberFormat("en", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const scores = [5, 4, 3, 2, 1] as const;

export function WaiterScorecard({
  waiter,
  changeStatus,
}: {
  waiter: WaiterPerformance;
  changeStatus: () => void;
}) {
  const initials = waiter.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("");
  const reviewedShare = waiter.reviews_received
    ? (waiter.reviews_reviewed / waiter.reviews_received) * 100
    : 0;

  return (
    <article className="waiter-scorecard">
      <header className="waiter-scorecard-header">
        <span className="waiter-avatar" aria-hidden="true">
          {initials}
        </span>
        <div>
          <h3>{waiter.name}</h3>
          <p>{waiter.email}</p>
        </div>
        <span className="waiter-status" data-active={waiter.active}>
          {waiter.active ? "Active" : "Inactive"}
        </span>
      </header>
      <dl className="waiter-metrics">
        <div>
          <dt>Delivered</dt>
          <dd>{number.format(waiter.delivered_orders)}</dd>
        </div>
        <div>
          <dt>Reviews received</dt>
          <dd>{number.format(waiter.reviews_received)}</dd>
        </div>
        <div>
          <dt>Guest rating</dt>
          <dd>
            {waiter.average_rating === null ? (
              <span className="waiter-unrated">Unrated</span>
            ) : (
              <>
                {rating.format(waiter.average_rating)}
                <small> / 5</small>
              </>
            )}
          </dd>
        </div>
      </dl>
      <div className="waiter-review-progress">
        <div>
          <span>Reviews started or resolved</span>
          <strong>
            {number.format(waiter.reviews_reviewed)} / {number.format(waiter.reviews_received)}
          </strong>
        </div>
        <span className="waiter-progress-track" aria-hidden="true">
          <span style={{ width: `${reviewedShare}%` }} />
        </span>
      </div>
      <details className="waiter-scorecard-details">
        <summary>
          Rating breakdown <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="waiter-scorecard-breakdown">
          {waiter.feedback_count > 0 ? (
            <>
              <p>
                Based on {number.format(waiter.feedback_count)} waiter-specific{" "}
                {waiter.feedback_count === 1 ? "rating" : "ratings"}.
              </p>
              <ol className="waiter-rating-bars">
                {scores.map((score) => (
                  <li key={score}>
                    <span>
                      <span className="sr-only">Score </span>
                      {score} <Star size={12} aria-hidden="true" />
                    </span>
                    <span className="waiter-progress-track" aria-hidden="true">
                      <span
                        style={{
                          width: `${(waiter[`rating_${score}`] / waiter.feedback_count) * 100}%`,
                        }}
                      />
                    </span>
                    <strong aria-label={`${waiter[`rating_${score}`]} ratings`}>
                      {number.format(waiter[`rating_${score}`])}
                    </strong>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p>No guest has rated this waiter in the selected period.</p>
          )}
        </div>
      </details>
      <footer>
        <button type="button" className="secondary" onClick={changeStatus}>
          {waiter.active ? "Deactivate account" : "Reactivate account"}
        </button>
      </footer>
    </article>
  );
}
