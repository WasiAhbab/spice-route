"use client";

import { useRef, useState } from "react";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { ScopeSelector } from "@/features/dashboard/components/scope-selector";
import { DateRange } from "@/features/dashboard/components/date-range";
import { useDateRange } from "@/features/dashboard/hooks/date-range";
import { AiInsightsPanel, type Readiness } from "@/features/dashboard/components/ai-insights-panel";
import type { Report } from "@/features/dashboard/types";
import { request } from "@/lib/api";

type SavedReport = {
  id: string;
  createdAt: string;
  from: string | null;
  to: string | null;
  report: Report;
};
type Latest = { reports: SavedReport[]; readiness?: Readiness };

const savedTime = (time: string) =>
  new Date(time).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" });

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
  const latest = useWorkspaceQuery<Latest>(valid ? `/analytics/summary/latest?${query}` : null);
  const history = useWorkspaceQuery<SavedReport[]>(
    branch ? `/analytics/summary/history?branch=${branch}` : null,
  );
  const [selected, setSelected] = useState<{ scope: string; id: string }>();
  const [generated, setGenerated] = useState<{ scope: string; report: Report }>();
  const [error, setError] = useState<{ scope: string; message: string }>();
  const [busyScope, setBusyScope] = useState("");
  const generating = useRef(false);
  const chosen =
    selected?.scope === query
      ? history.data?.find((report) => report.id === selected.id)
      : undefined;
  const saved = chosen ?? latest.data?.reports[0];
  const report =
    chosen?.report ?? (generated?.scope === query ? generated.report : saved?.report) ?? null;

  async function generate() {
    if (!valid || !latest.data?.readiness?.configured || generating.current) return;
    generating.current = true;
    setBusyScope(query);
    setError(undefined);
    try {
      const result = await request<Report>(`/analytics/summary?${query}`, undefined, "POST");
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
    <>
      <ScopeSelector />
      <DateRange {...dates} />
      {saved && (
        <p className="muted">
          Saved {savedTime(saved.createdAt)} · {savedRange(saved)}. Viewing saved reports uses no AI
          quota.
        </p>
      )}
      <AiInsightsPanel
        report={report}
        busy={!!busyScope}
        readiness={latest.data?.readiness}
        scoped={valid}
        checking={latest.loading}
        error={(error?.scope === query ? error.message : latest.error) ?? ""}
        onRetry={latest.retry}
        onGenerate={() => void generate()}
      />
      <section className="panel">
        <h3>Report history</h3>
        {history.error ? (
          <p role="alert">
            {history.error}{" "}
            <button className="secondary" onClick={history.retry}>
              Retry
            </button>
          </p>
        ) : history.loading && !history.data ? (
          <p role="status">Loading saved reports…</p>
        ) : history.data?.length ? (
          history.data.map((item) => (
            <div className="record" key={item.id}>
              <div>
                <strong>{savedTime(item.createdAt)}</strong>
                <small>
                  {savedRange(item)} · {item.report.commentCount} comments
                </small>
              </div>
              <button
                className="secondary"
                onClick={() => setSelected({ scope: query, id: item.id })}
              >
                Open report
              </button>
            </div>
          ))
        ) : (
          <p className="muted">
            {branch
              ? "No saved reports for this branch yet."
              : "Choose a branch to see its saved reports."}
          </p>
        )}
      </section>
    </>
  );
}
