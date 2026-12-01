"use client";
import { Pencil, UserRound, Phone } from "lucide-react";
import type { FeedbackRow } from "../types";
import { statuses } from "../types";

export function FeedbackCard({
  row,
  onReview,
}: {
  row: FeedbackRow;
  onReview: (row: FeedbackRow) => void;
}) {
  const rating = Math.max(0, Math.min(5, row.rating));
  const phone = row.phone?.trim();
  return (
    <article className="feedback-row">
      <span className="stars" aria-label={`${rating} out of 5 stars`}>
        {"★".repeat(rating)}
        {"☆".repeat(5 - rating)}
      </span>
      <small>
        {row.restaurant_name} · {row.branch_name} · {row.table_label} · {row.language} ·{" "}
        {new Date(row.created_at).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" })}
      </small>
      {(row.food_rating || row.environment_rating || row.staff_rating || row.overall_rating) && (
        <p className="muted">
          Taste {row.food_rating ?? "—"} · Environment {row.environment_rating ?? "—"} · Staff{" "}
          {row.staff_rating ?? "—"} · Overall {row.overall_rating ?? row.rating}
          {row.waiter_rating ? ` · ${row.waiter_name || "Waiter"} ${row.waiter_rating}` : ""}
        </p>
      )}
      <p>{row.comment || "Rating only"}</p>
      <div className="feedback-contact">
        <div className="feedback-contact-item">
          <UserRound size={16} />
          <div className="feedback-contact-details">
            <span className="feedback-contact-label">Customer name</span>
            <span className="feedback-contact-value">{row.customer_name || "Anonymous guest"}</span>
          </div>
        </div>
        <div className="feedback-contact-item">
          <Phone size={16} />
          <div className="feedback-contact-details">
            <span className="feedback-contact-label">Phone number</span>
            {phone && /^\+[1-9][0-9]{1,14}$/.test(phone) ? (
              <a className="feedback-contact-value" href={`tel:${phone}`}>
                {phone}
              </a>
            ) : (
              <span className="feedback-contact-value">{phone || "Not provided"}</span>
            )}
          </div>
        </div>
      </div>
      <div className="directory-toolbar">
        <span className="tag">{statuses[row.review_status] || row.review_status}</span>
        <button type="button" className="secondary" onClick={() => onReview(row)}>
          <Pencil size={15} /> Review
        </button>
      </div>
      {row.internal_note && (
        <p className="internal-note">
          <strong>Internal note:</strong> {row.internal_note}
        </p>
      )}
    </article>
  );
}
