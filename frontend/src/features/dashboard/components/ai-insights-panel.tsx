import {
  CircleAlert,
  LoaderCircle,
  MessageSquareText,
  NotebookPen,
  RotateCw,
  Sparkles,
} from "lucide-react";

export type Readiness = {
  configured: boolean;
  commentCount: number;
  responseCount: number;
  rangeTooLarge: boolean;
};

export function AiInsightsPanel({
  busy,
  readiness,
  scoped,
  checking,
  error,
  onRetry,
  onGenerate,
}: {
  busy: boolean;
  readiness?: Readiness;
  scoped: boolean;
  checking: boolean;
  error: string;
  onRetry: () => void;
  onGenerate: () => void;
}) {
  const required = 5;
  const comments = readiness?.commentCount ?? 0;
  const enough = comments >= required;
  const ready = readiness?.configured && enough && !readiness.rangeTooLarge;
  const guidance = readiness
    ? readiness.rangeTooLarge
      ? "Choose a shorter date range for a new report."
      : enough
        ? "This selection has enough written feedback."
        : `Add ${required - comments} more usable ${required - comments === 1 ? "comment" : "comments"} in this date range. Ratings alone do not count.`
    : checking
      ? "Checking feedback in this date range…"
      : scoped
        ? "Report availability could not be checked."
        : "Choose a branch and a valid date range.";

  return (
    <section
      className="panel insights-readiness"
      aria-labelledby="insights-readiness-title"
      data-motion="enter"
    >
      <div className="insights-section-heading">
        <NotebookPen size={21} aria-hidden="true" />
        <div>
          <h2 id="insights-readiness-title">Report readiness</h2>
          <p className="muted">Use written feedback to spot recurring themes in this branch.</p>
        </div>
      </div>
      {readiness && (
        <dl className="insights-stats">
          <div>
            <dt>
              <NotebookPen size={15} aria-hidden="true" /> Usable comments
            </dt>
            <dd>{comments > 500 ? "500+" : comments}</dd>
          </div>
          <div>
            <dt>
              <MessageSquareText size={15} aria-hidden="true" /> Total responses
            </dt>
            <dd>{readiness.responseCount}</dd>
          </div>
        </dl>
      )}
      <div className="insights-progress" role="status">
        {readiness && !enough && !readiness.rangeTooLarge && (
          <progress
            aria-label="Usable comments toward report minimum"
            max={required}
            value={comments}
          />
        )}
        <p>{busy ? "Analyzing guest comments and preparing your report…" : guidance}</p>
      </div>
      {readiness && !readiness.configured && (
        <p className="insights-notice" role="status">
          <CircleAlert size={18} aria-hidden="true" />
          Gemini is unavailable. Ask your Spice Route administrator to connect it.
        </p>
      )}
      {error && (
        <p className="insights-notice insights-report-error" role="alert">
          {error}
        </p>
      )}
      <div className="insights-report-actions">
        <button
          type="button"
          data-tutorial="insights"
          disabled={busy || checking || !scoped || !ready}
          onClick={onGenerate}
        >
          {busy ? (
            <LoaderCircle className="spin" size={18} aria-hidden="true" />
          ) : (
            <Sparkles size={18} aria-hidden="true" />
          )}
          {busy ? "Generating report…" : "Generate new report"}
        </button>
        {scoped && !checking && !readiness?.configured && (
          <button type="button" className="secondary" onClick={onRetry}>
            <RotateCw size={16} aria-hidden="true" /> Check availability
          </button>
        )}
      </div>
    </section>
  );
}
