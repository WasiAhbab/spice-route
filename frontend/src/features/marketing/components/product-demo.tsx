"use client";
import { useState } from "react";
import "../styles/product-demo.css";
import { CheckCircle, QrCode, Sparkles, Star } from "lucide-react";
export function ProductDemo() {
  const [rating, setRating] = useState(0),
    [sent, setSent] = useState(false),
    [comment, setComment] = useState("");
  return (
    <section className="marketing-demo" id="demo">
      <div className="marketing-demo-copy">
        <span className="marketing-kicker">THE EXPERIENCE</span>
        <h2>
          From the table
          <br />
          to your next decision.
        </h2>
        <p>
          Try the guest experience yourself. Nothing you enter here is sent to a restaurant or saved
          to our database.
        </p>
        <div className="demo-step">
          <QrCode />
          <div>
            <strong>Scan the table QR</strong>
            <p>A unique QR code for every table.</p>
          </div>
        </div>
        <div className="demo-step">
          <Star />
          <div>
            <strong>Share feedback</strong>
            <p>Quick, multilingual feedback without a login.</p>
          </div>
        </div>
        <div className="demo-step">
          <Sparkles />
          <div>
            <strong>Review the visit</strong>
            <p>Review feedback, find trends and use AI insights to plan your next move.</p>
          </div>
        </div>
      </div>
      <div className="demo-phone" data-reveal>
        <div className="demo-phone-top">
          <span>Spice Route</span>
          <span>Guest demo</span>
        </div>
        {sent ? (
          <div className="demo-thanks" data-motion="enter" role="status">
            <CheckCircle size={48} />
            <h2>Thank you!</h2>
            <p>Your sample feedback was not recorded.</p>
            <button
              onClick={() => {
                setSent(false);
                setRating(0);
                setComment("");
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (rating) setSent(true);
            }}
          >
            <small>Sample restaurant · Table 01</small>
            <h2>How was your visit?</h2>
            <div className="demo-stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n} stars`}
                  aria-pressed={rating === n}
                  onClick={() => setRating(n)}
                >
                  <Star fill={n <= rating ? "currentColor" : "none"} />
                </button>
              ))}
            </div>
            <label>
              Tell us more (optional)
              <textarea
                value={comment}
                maxLength={2000}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                placeholder="Share your experience…"
              />
            </label>
            <button type="submit" disabled={!rating}>
              Try feedback
            </button>
            <small>Demo only. No data is submitted.</small>
          </form>
        )}
      </div>
    </section>
  );
}
