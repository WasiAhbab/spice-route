"use client";
import type { Report } from "../types";
import { CircleAlert, LoaderCircle, Sparkles } from "lucide-react";
import "../styles/insights-readiness.css";

export type Readiness = {
  configured: boolean;
  commentCount: number;
  responseCount: number;
  rangeTooLarge: boolean;
};

export function AiInsightsPanel({
  report,
  busy,
  readiness,
  scoped,
  checking,
  error,
  onRetry,
  onGenerate,
}: {
  report: Report | null;
  busy: boolean;
  readiness?: Readiness;
  scoped: boolean;
  checking: boolean;
  error: string;
  onRetry: () => void;
  onGenerate: () => void;
}) {
  const enough = (readiness?.commentCount ?? 0) >= 5;
  const canGenerate = readiness?.configured && enough && !readiness.rangeTooLarge;
  return (
    <section className="panel">
      <h3>Turn feedback into action</h3>
      <p className="muted">
        Find recurring themes and suggested actions in written feedback for this branch.
      </p>
      <div className="insights-readiness">
        {readiness ? (
          <>
            <p>
              <strong>{readiness.commentCount > 500 ? "500+" : readiness.commentCount}</strong>{" "}
              usable {readiness.commentCount === 1 ? "comment" : "comments"} ·{" "}
              {readiness.responseCount} {readiness.responseCount === 1 ? "response" : "responses"}
            </p>
            {!readiness.configured && (
              <div className="insights-connection-note" role="status">
                <CircleAlert size={18} aria-hidden="true" />
                <span>
                  Gemini is disconnected. Ask your Spice Route administrator to connect it.
                </span>
              </div>
            )}
            {readiness.rangeTooLarge ? (
              <p>Choose a shorter date range for a new report.</p>
            ) : (
              !enough && (
                <p>
                  Choose a date range with at least five usable comments. Ratings alone do not
                  count.
                </p>
              )
            )}
          </>
        ) : (
          <p role="status">
            {checking
              ? "Checking feedback for this date range…"
              : scoped
                ? "Report availability could not be checked."
                : "Choose a branch and date range."}
          </p>
        )}
        <div className="insights-report-actions">
          <button disabled={busy || checking || !canGenerate} onClick={onGenerate}>
            {busy ? (
              <LoaderCircle className="spin" size={18} aria-hidden="true" />
            ) : (
              <Sparkles size={18} aria-hidden="true" />
            )}
            {busy ? "Generating report…" : "Generate new report"}
          </button>
          {scoped && !checking && !readiness?.configured && (
            <button type="button" className="secondary" onClick={onRetry}>
              Check connection
            </button>
          )}
        </div>
        {error && (
          <p className="insights-report-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {report && (
        <div className="ai-report">
          <div className="ai-report-header">
            <div>
              <span className="ai-eyebrow">FEEDBACK ANALYSIS</span>
              <h2>Customer sentiment</h2>
              <p>Insights from your customer feedback</p>
            </div>
            <span className={`ai-sentiment ${report.sentiment.toLowerCase()}`}>
              {report.sentiment}
            </span>
          </div>

          <div className="ai-metrics">
            <div className="ai-metric">
              <span>Comments analyzed</span>
              <strong>{report.commentCount}</strong>
            </div>
            <div className="ai-metric praise">
              <span>Praise mentions</span>
              <strong>
                {report.topics.filter((t) => t.kind === "praise").reduce((n, t) => n + t.count, 0)}
              </strong>
            </div>
            <div className="ai-metric complaint">
              <span>Complaint mentions</span>
              <strong>
                {report.topics
                  .filter((t) => t.kind === "complaint")
                  .reduce((n, t) => n + t.count, 0)}
              </strong>
            </div>
          </div>

          <h3 className="ai-section-title">Key findings</h3>

          <div className="ai-topics">
            {report.topics.map((t, i) => (
              <article className={`ai-topic ${t.kind}`} key={i}>
                <div className="ai-topic-header">
                  <div>
                    <span className={`ai-topic-label ${t.kind}`}>
                      {t.kind === "praise" ? "Positive feedback" : "Needs attention"}
                    </span>
                    <h3>{t.title}</h3>
                  </div>
                  <span className="ai-mention">
                    {t.count} {t.count === 1 ? "mention" : "mentions"}
                  </span>
                </div>

                <div className="ai-evidence">
                  <span className="ai-eyebrow">CUSTOMER COMMENTS</span>
                  {t.examples.map((x, j) => (
                    <blockquote key={j}>{x}</blockquote>
                  ))}
                </div>

                <div className="ai-recommendation">
                  <span className="ai-eyebrow">RECOMMENDED ACTION</span>
                  <p>{t.suggestion}</p>
                </div>
              </article>
            ))}
          </div>

          <p className="ai-report-footer">
            Based on submitted customer comments. A comment may contribute to multiple findings.
          </p>
        </div>
      )}
    </section>
  );
}
