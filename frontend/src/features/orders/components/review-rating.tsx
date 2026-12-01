import { Check } from "lucide-react";
import "../styles/review-ratings.css";
import "../styles/review-emoji.css";

const ratings = [
  { value: 1, label: "Very poor", mood: "upset" },
  { value: 2, label: "Poor", mood: "disappointed" },
  { value: 3, label: "Okay", mood: "neutral" },
  { value: 4, label: "Good", mood: "happy" },
  { value: 5, label: "Excellent", mood: "delighted" },
];

export function ReviewRating({
  name,
  question,
  value,
  onChange,
  required = false,
  disabled = false,
}: {
  name: string;
  question: string;
  value?: number;
  onChange: (value: number) => void;
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <fieldset className="review-rating" disabled={disabled}>
      <legend>
        <span>{question}</span>
        {required && <span className="review-required">Required</span>}
      </legend>
      <div className="review-rating-options">
        {ratings.map(({ value: score, label, mood }) => (
          <label className="review-rating-option" key={score} data-mood={mood}>
            <input
              type="radio"
              name={name}
              value={score}
              checked={value === score}
              required={required}
              onChange={() => onChange(score)}
              aria-label={`${label}, ${score} out of 5`}
            />
            <span className="review-rating-tile">
              <span className="review-emoji-stage" aria-hidden="true">
                <span className="review-emoji">
                  <i className="review-emoji-brow left" />
                  <i className="review-emoji-brow right" />
                  <i className="review-emoji-eye left" />
                  <i className="review-emoji-eye right" />
                  <i className="review-emoji-mouth" />
                  <i className="review-emoji-tear" />
                </span>
                <i className="review-emoji-sparks" />
              </span>
              <span className="review-rating-label">{label}</span>
              <Check className="review-rating-check" size={10} strokeWidth={3} aria-hidden="true" />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
