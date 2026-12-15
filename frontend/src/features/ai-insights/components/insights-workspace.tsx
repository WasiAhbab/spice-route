"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  MessageSquareText,
  Star,
  CalendarDays,
  FileClock,
  FileText,
  History,
  Sparkles,
} from "lucide-react";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { ScopeSelector } from "@/features/dashboard/components/scope-selector";
import { DateRange } from "@/features/dashboard/components/date-range";
import { useDateRange } from "@/features/dashboard/hooks/date-range";
import { AiInsightsPanel, type Readiness } from "@/features/dashboard/components/ai-insights-panel";
import { WorkspaceIntro } from "@/features/dashboard/components/workspace-intro";
import type { Report } from "@/features/dashboard/types";
import { request } from "@/lib/api";
import { InsightsReport } from "./insights-report";
import "../styles/insights-workspace.css";

type SavedReport = {
  id: string;
  createdAt: string;
  from: string | null;
  to: string | null;
  report: Report;
};
type GuestComment = { rating: number; createdAt: string; text: string };
type Latest = { reports: SavedReport[]; readiness?: Readiness; recentComments?: GuestComment[] };

function RecentFeedback({ comments }: { comments: GuestComment[] }) {
  return (
    <section className="panel insights-comments" aria-labelledby="recent-comments">
      <header>
        <div className="insights-section-heading">
          <MessageSquareText size={20} aria-hidden="true" />
          <h2 id="recent-comments">Latest guest comments</h2>
        </div>
        <Link href="/dashboard/feedback">
          Guest feedback <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      {comments.length ? (
        <ul>
          {comments.map(({ text, rating, createdAt }, index) => (
            <li key={createdAt + index}>
              <div>
                <strong>
                  <Star size={14} fill="currentColor" aria-hidden="true" /> {rating}/5
                </strong>
                <time dateTime={createdAt}>{savedTime.format(new Date(createdAt))}</time>
              </div>
              <blockquote dir="auto">{text}</blockquote>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No written feedback to show for these dates.</p>
      )}
    </section>
  );
}

const savedTime = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  dateStyle: "medium",
  timeStyle: "short",
});

function savedRange(report: SavedReport) {
  return report.from
    ? [report.from, report.to].filter(Boolean).join(" – ")
    : "Historical range unavailable";
}

export function InsightsWorkspace() {
  const { branch } = useWorkspace();
  const dates = useDateRange();
  const { from, to } = dates;
  const valid = !!(branch && from && to && from <= to);
  const query = valid ? new URLSearchParams({ branch, from, to }).toString() : "";
  const currentQuery = useRef(query);
  currentQuery.current = query;
  const latest = useWorkspaceQuery<Latest>(valid ? `/analytics/summary/latest?${query}` : null);
  const history = useWorkspaceQuery<SavedReport[]>(
    branch ? `/analytics/summary/history?branch=${branch}` : null,
  );
  const [selected, setSelected] = useState<{ scope: string; id: string }>();
  const [generated, setGenerated] = useState<{ scope: string; report: Report }>();
  const [error, setError] = useState<{ scope: string; message: string }>();
  const [busyScope, setBusyScope] = useState("");
  const generating = useRef(false);
  const reportHeading = useRef<HTMLHeadingElement>(null);
  const revealReport = useRef<string | null>(null);
  const chosen =
    selected?.scope === query
      ? history.data?.find((report) => report.id === selected.id)
      : undefined;
  const fresh = generated?.scope === query ? generated.report : undefined;
  const saved = chosen ?? (!fresh ? latest.data?.reports[0] : undefined);
  const report = chosen?.report ?? fresh ?? saved?.report ?? null;

  useEffect(() => {
    if (!report || revealReport.current !== query) return;
    revealReport.current = null;
    reportHeading.current?.focus({ preventScroll: true });
    reportHeading.current?.scrollIntoView({ block: "start" });
  }, [query, report, selected]);

  async function generate() {
    if (!valid || !latest.data?.readiness?.configured || generating.current) return;
    generating.current = true;
    setBusyScope(query);
    setError(undefined);
    try {
      const result = await request<Report>(`/analytics/summary?${query}`, undefined, "POST");
      if (currentQuery.current === query) revealReport.current = query;
      setSelected((previous) => (previous?.scope === query ? undefined : previous));
      setGenerated({ scope: query, report: result });
      latest.retry();
      history.retry();
    } catch (failure) {
      const message =
        failure instanceof Error
          ? failure.message
          : "The report could not be generated. Try again.";
      setError({ scope: query, message });
    } finally {
      generating.current = false;
      setBusyScope("");
    }
  }

  return (
    <div className="insights-workspace">
      <WorkspaceIntro
        title="Turn feedback into action"
        description="See what guests keep mentioning, from standout dishes to service issues worth a closer look."
        icon={Sparkles}
        tone="spice"
      />
      <section className="panel insights-scope" aria-labelledby="insights-scope-title">
        <div className="insights-section-heading">
          <CalendarDays size={20} aria-hidden="true" />
          <h2 id="insights-scope-title">Choose a location and date range</h2>
        </div>
        <div className="insights-scope-fields">
          <ScopeSelector />
          <DateRange {...dates} />
        </div>
      </section>
      {latest.data?.recentComments && <RecentFeedback comments={latest.data.recentComments} />}
      <div className="insights-overview-grid">
        <AiInsightsPanel
          busy={!!busyScope}
          readiness={latest.data?.readiness}
          scoped={valid}
          checking={latest.loading}
          error={(error?.scope === query ? error.message : latest.error) ?? ""}
          onRetry={latest.retry}
          onGenerate={() => void generate()}
        />
        <section className="panel insights-history" aria-labelledby="insights-history-title">
          <div className="insights-section-heading">
            <History size={21} aria-hidden="true" />
            <div>
              <h2 id="insights-history-title">Report history</h2>
              <p className="muted">Opening saved reports uses no AI quota.</p>
            </div>
          </div>
          {history.error ? (
            <p className="insights-notice" role="alert">
              {history.error}{" "}
              <button type="button" className="secondary" onClick={history.retry}>
                Retry
              </button>
            </p>
          ) : history.loading && !history.data ? (
            <p role="status">Loading saved reports…</p>
          ) : history.data?.length ? (
            <ul className="insights-history-list">
              {history.data.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="secondary insights-history-button"
                    aria-label={`Open report saved ${savedTime.format(new Date(item.createdAt))}`}
                    aria-current={saved?.id === item.id ? "true" : undefined}
                    onClick={() => {
                      revealReport.current = query;
                      setSelected({ scope: query, id: item.id });
                    }}
                  >
                    <FileText size={18} aria-hidden="true" />
                    <span>
                      <strong>{savedTime.format(new Date(item.createdAt))}</strong>
                      <small>
                        {savedRange(item)} · {item.report.commentCount} comments
                      </small>
                    </span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="insights-history-empty">
              <FileClock size={26} aria-hidden="true" />
              <p>
                {branch
                  ? "No saved reports for this branch yet."
                  : "Choose a branch to see its saved reports."}
              </p>
            </div>
          )}
        </section>
      </div>
      {report && (
        <InsightsReport
          key={saved?.id ?? query}
          headingRef={reportHeading}
          report={report}
          caption={
            saved
              ? `${savedRange(saved)} · Saved ${savedTime.format(new Date(saved.createdAt))}`
              : `${from} – ${to} · New report`
          }
        />
      )}
    </div>
  );
}
