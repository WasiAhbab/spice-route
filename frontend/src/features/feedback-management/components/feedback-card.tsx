import {
  Armchair,
  CalendarDays,
  ChefHat,
  ClipboardPenLine,
  ConciergeBell,
  Languages,
  MapPin,
  Phone,
  Quote,
  Star,
  UserRound,
} from "lucide-react";
import { statuses, type FeedbackRow } from "../types";

const date = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  dateStyle: "medium",
  timeStyle: "short",
});

export function FeedbackCard({
  row,
  onReview,
}: {
  row: FeedbackRow;
  onReview: (row: FeedbackRow) => void;
}) {
  const rating = Math.max(0, Math.min(5, row.rating));
  const phone = row.phone?.trim();
  const comment = row.comment?.trim();
  const shownRatings = [
    { key: "food", label: "Taste", score: row.food_rating, Icon: ChefHat },
    { key: "room", label: "Atmosphere", score: row.environment_rating, Icon: Armchair },
    { key: "staff", label: "Staff", score: row.staff_rating, Icon: ConciergeBell },
    { key: "overall", label: "Overall", score: row.overall_rating, Icon: Star },
    {
      key: "waiter",
      label: row.waiter_name || "Waiter",
      score: row.waiter_rating,
      Icon: UserRound,
    },
  ].filter(({ score }) => score !== null && score !== undefined);

  return (
    <article className="panel guest-response" data-motion="enter">
      <header className="guest-response-heading">
        <div>
          <div className="guest-rating" role="img" aria-label={`${rating} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map((number) => (
              <Star key={number} size={17} data-filled={number <= rating} aria-hidden="true" />
            ))}
            <strong aria-hidden="true">
              {rating}
              <span>/5</span>
            </strong>
          </div>
          <p className="guest-response-location">
            <MapPin size={15} aria-hidden="true" />
            {[row.restaurant_name, row.branch_name, row.table_label].filter(Boolean).join(" · ")}
          </p>
        </div>
        <span className="guest-response-status" data-status={row.review_status}>
          {statuses[row.review_status] || row.review_status}
        </span>
      </header>
      <p className="guest-response-meta">
        <span>
          <CalendarDays size={14} aria-hidden="true" />
          <time dateTime={row.created_at}>{date.format(new Date(row.created_at))}</time>
        </span>
        {row.language && (
          <span>
            <Languages size={14} aria-hidden="true" />
            {row.language}
          </span>
        )}
      </p>
      {comment ? (
        <blockquote className="guest-response-quote">
          <Quote size={19} aria-hidden="true" />
          <p>{comment}</p>
        </blockquote>
      ) : (
        <p className="guest-response-rating-only">Rating only</p>
      )}
      {!!shownRatings.length && (
        <dl className="guest-response-scores">
          {shownRatings.map(({ key, label, score, Icon }) => (
            <div key={key}>
              <dt>
                <Icon size={14} aria-hidden="true" />
                {label}
              </dt>
              <dd>
                {score}
                <span>/5</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {row.internal_note && (
        <div className="guest-response-note">
          <strong>Internal note</strong>
          <p>{row.internal_note}</p>
        </div>
      )}
      <footer className="guest-response-footer">
        <div className="guest-response-contact">
          <span>
            <UserRound size={15} aria-hidden="true" />
            {row.customer_name || "Anonymous guest"}
          </span>
          {phone && (
            <span>
              <Phone size={15} aria-hidden="true" />
              {/^\+[1-9][0-9]{1,14}$/.test(phone) ? <a href={`tel:${phone}`}>{phone}</a> : phone}
            </span>
          )}
        </div>
        <button
          type="button"
          className="secondary"
          data-tutorial="feedback"
          onClick={() => onReview(row)}
        >
          <ClipboardPenLine size={16} aria-hidden="true" /> Review
        </button>
      </footer>
    </article>
  );
}
