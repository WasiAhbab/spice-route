"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, Inbox, MessageSquareHeart, ShieldAlert } from "lucide-react";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { WorkspaceIntro } from "@/features/dashboard/components/workspace-intro";
import { Pagination } from "@/components/ui/pagination";
import { request, download } from "@/lib/api";
import type { Row } from "@/features/dashboard/types";
import { FeedbackFilters, blankFilters, type Filters } from "./feedback-filters";
import { FeedbackCard } from "./feedback-card";
import { statuses, type FeedbackPage, type FeedbackRow } from "../types";
import "../styles/feedback-workspace.css";

export function FeedbackWorkspace() {
  const workspace = useWorkspace();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const attention = params.get("attention") === "true";
  const value = { ...blankFilters };
  (Object.keys(value) as (keyof Filters)[]).forEach((key) => {
    value[key] = params.get(key) || "";
  });
  const parsedPage = Number(params.get("page") || 0);
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage >= 0 ? Math.min(parsedPage, 2147483647) : 0;

  function encode(filters: Filters, pageNumber: number) {
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([key, entry]) => {
      if (entry) query.set(key, entry);
    });
    if (attention) query.set("attention", "true");
    if (pageNumber) query.set("page", String(pageNumber));
    return query.toString();
  }

  function navigate(filters: Filters, pageNumber = 0) {
    const query = encode(filters, pageNumber);
    router.replace(pathname + (query ? `?${query}` : ""), { scroll: false });
  }

  const valid = !value.from || !value.to || value.from <= value.to;
  const query = encode(value, page);
  const rows = useWorkspaceQuery<FeedbackPage>(valid ? `/analytics/feedback/page?${query}` : null);
  const tables = useWorkspaceQuery<Row[]>(value.branch ? `/manage/tables/${value.branch}` : null);
  const count = rows.data?.totalElements;

  function review(row: FeedbackRow) {
    setDialog({
      title: "Review guest feedback",
      description: "Set a follow-up status or leave a private note for your team.",
      submitLabel: "Save review",
      fields: (
        <>
          <label>
            Review status
            <select name="status" defaultValue={row.review_status}>
              {Object.entries(statuses).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Internal note
            <textarea name="note" rows={5} maxLength={2000} defaultValue={row.internal_note} />
          </label>
        </>
      ),
      submit: async (data) => {
        await request(
          `/analytics/feedback/${row.id}/review?branch=${encodeURIComponent(row.branch_id)}`,
          undefined,
          "PATCH",
          { status: data.get("status"), note: data.get("note"), version: row.version },
        );
        workspace.invalidate();
        workspace.toast("Review status saved");
      },
    });
  }

  return (
    <div className="feedback-workspace">
      <WorkspaceIntro
        heading="h1"
        title={attention ? "Complaint inbox" : "Guest feedback"}
        description={
          attention
            ? "Follow up on unresolved one- and two-star feedback."
            : "Read what guests shared about the food, the dining room, and your team."
        }
        icon={attention ? ShieldAlert : MessageSquareHeart}
        tone="garden"
      >
        {attention && (
          <button
            type="button"
            className="secondary"
            onClick={() => router.replace(pathname, { scroll: false })}
          >
            All feedback
          </button>
        )}
        <button
          type="button"
          className="secondary"
          disabled={!count || !valid || workspace.busy}
          onClick={() =>
            void workspace.action(() =>
              download(`/analytics/feedback/export?${encode(value, 0)}`, "", "feedback.csv"),
            )
          }
        >
          <Download size={16} aria-hidden="true" /> Export CSV
        </button>
      </WorkspaceIntro>
      <FeedbackFilters
        value={value}
        overview={workspace.overview}
        tables={tables.data ?? []}
        onChange={(next) => navigate(next)}
      />
      <section className="feedback-results" aria-labelledby="feedback-results-title">
        <div className="feedback-results-heading">
          <h2 id="feedback-results-title">Responses</h2>
          {count !== undefined && (
            <span role="status">
              {count.toLocaleString("en-BD")} {count === 1 ? "response" : "responses"}
            </span>
          )}
        </div>
        {!valid ? (
          <p className="error" role="alert">
            From date must not be after To date.
          </p>
        ) : rows.error ? (
          <p className="error" role="alert">
            {rows.error}{" "}
            <button type="button" className="secondary" onClick={rows.retry}>
              Retry
            </button>
          </p>
        ) : rows.loading && !rows.data ? (
          <p className="panel feedback-loading" role="status">
            Loading feedback…
          </p>
        ) : !rows.data?.content.length ? (
          <div className="panel feedback-empty">
            <Inbox size={26} aria-hidden="true" />
            <div>
              <h3>No matching responses</h3>
              <p>Try another filter or wait for new guest feedback.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="feedback-list" key={query}>
              {rows.data.content.map((row) => (
                <FeedbackCard key={row.id} row={row} onReview={review} />
              ))}
            </div>
            <Pagination
              page={rows.data.page}
              pages={rows.data.totalPages}
              total={rows.data.totalElements}
              size={rows.data.size}
              onChange={(p) => navigate(value, p)}
            />
          </>
        )}
      </section>
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(null)} />}
    </div>
  );
}
