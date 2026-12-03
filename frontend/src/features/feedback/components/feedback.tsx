"use client";

import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/api";
import { Leaf, CheckCircle } from "lucide-react";
import { copy, type Language } from "../feedback-copy";
import { GuestContactFields, useGuestContact } from "./guest-contact-fields";
import "../styles/guest-visit.css";

type FeedbackInfo = {
  restaurant: string;
  branch: string;
  label: string;
  welcome_message?: string;
  thank_you_message?: string;
  collect_contact?: boolean;
};

type FeedbackProps = {
  token: string;
  preview?: boolean;
};

export default function Feedback({ token, preview = false }: FeedbackProps) {
  const [info, setInfo] = useState<FeedbackInfo | null>(null);
  const [lang, setLang] = useState<Language>("en");
  const [rating, setRating] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const contact = useGuestContact();
  const submitting = useRef(false);
  const c = copy[lang];

  useEffect(() => {
    let active = true;

    request<FeedbackInfo>(`/public/feedback/${token}`)
      .then((data) => {
        if (active) {
          setInfo(data);
        }
      })
      .catch((exception) => {
        if (active) {
          setError(
            exception instanceof Error ? exception.message : "Unable to load feedback form.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview) {
      return;
    }

    if (submitting.current || !rating || !info) {
      return;
    }

    setError("");
    const details = info.collect_contact !== false ? contact.validated() : {};
    if (!details) return;

    const formData = new FormData(event.currentTarget);

    submitting.current = true;
    setBusy(true);

    try {
      await request(`/public/feedback/${token}`, undefined, "POST", {
        comment: String(formData.get("comment") || "").trim(),
        ...details,
        rating,
        language: lang,
      });

      setDone(true);
    } catch (exception) {
      setError(
        exception instanceof Error
          ? exception.message
          : "Unable to submit feedback. Please try again.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="guest">
      <section className="guest-card">
        {preview && (
          <div className="guest-preview-banner" role="status">
            <span className="guest-preview-indicator" />

            <div>
              <strong>{lang === "bn" ? "প্রিভিউ মোড" : "Preview mode"}</strong>

              <p>
                {lang === "bn"
                  ? "এটি শুধুমাত্র পরীক্ষার জন্য। কোনো মতামত সংরক্ষণ করা হবে না।"
                  : lang === "mixed"
                    ? "Eti shudhu preview. Kono feedback save hobe na."
                    : "Test your customer experience without recording feedback."}
              </p>
            </div>
          </div>
        )}
        <div className="guest-visit-head">
          <span className="guest-visit-mark">
            <Leaf size={20} aria-hidden="true" /> Spice Route
          </span>
          <select
            aria-label="Language"
            value={lang}
            disabled={busy}
            onChange={(event) => setLang(event.target.value as Language)}
          >
            <option value="en">English</option>
            <option value="bn">বাংলা</option>
            <option value="mixed">Banglish</option>
          </select>
        </div>

        {done ? (
          <div className="thanks" role="status">
            <CheckCircle size={48} />

            <h1>{info?.thank_you_message || c.thanks}</h1>
          </div>
        ) : info ? (
          <>
            <p className="guest-visit-location">
              {info.restaurant} · {info.branch} · {info.label}
            </p>

            <h1>{info.welcome_message || c.title}</h1>

            <form onSubmit={handleSubmit}>
              <div className="rating-picker" role="group" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((number) => (
                  <button
                    type="button"
                    key={number}
                    aria-label={`${number} stars`}
                    aria-pressed={number === rating}
                    disabled={busy}
                    onClick={() => setRating(number)}
                    className={number <= rating ? "lit" : ""}
                  >
                    ★
                  </button>
                ))}
              </div>

              <label>
                {c.comment}

                <textarea name="comment" rows={4} maxLength={2000} disabled={busy} />
              </label>

              {info.collect_contact !== false && (
                <GuestContactFields contact={contact} language={lang} busy={busy} />
              )}
              <button type="submit" disabled={preview || !rating || busy} aria-busy={busy}>
                {preview
                  ? lang === "bn"
                    ? "প্রিভিউতে সাবমিশন বন্ধ"
                    : "Submission disabled in preview"
                  : busy
                    ? c.submitting
                    : c.submit}
              </button>
            </form>
          </>
        ) : !error ? (
          <p role="status">{c.loading}</p>
        ) : (
          <div className="directory-empty">
            <Leaf size={28} />
            <strong>{c.unavailable}</strong>
            <p>{c.unavailableHint}</p>
          </div>
        )}

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        <small>{c.footer}</small>
      </section>
    </main>
  );
}
