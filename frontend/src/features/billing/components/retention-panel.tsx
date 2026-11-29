"use client";

import { useState } from "react";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";

type LockedResource = {
  id: string;
  kind: "restaurant" | "branch" | "table";
  name: string;
  parent: string;
};
type RetentionPage = { rows: LockedResource[]; total: number };

export function RetentionPanel({ changed }: { changed: () => void }) {
  const [page, setPage] = useState(0);
  const [dialog, setDialog] = useState<DialogSpec>();
  const { refresh } = useWorkspace();
  const resources = useWorkspaceQuery<RetentionPage>(`/manage/subscription/retention?page=${page}`);

  function choose(row: LockedResource) {
    setDialog({
      title: `Keep ${row.name} in your workspace?`,
      description: `This ${row.kind} will take priority within your current plan. Another resource in the same quota may become locked and its QR links may stop accepting feedback. Nothing will be deleted.`,
      submitLabel: "Keep this resource",
      submit: async () => {
        await request(`/manage/subscription/retention/${row.kind}/${row.id}`, undefined, "POST");
        await refresh();
        setPage(0);
        changed();
      },
    });
  }

  return (
    <section className="panel">
      <h3>Choose resources to keep</h3>
      <p className="muted">
        By default, older resources remain available first. For older accounts without creation
        history, the ordering is stable but may not reflect their original creation dates. You can
        prioritize a different restaurant, branch or table without exceeding your current plan.
      </p>
      {resources.error ? (
        <p role="alert">{resources.error}</p>
      ) : resources.loading ? (
        <p role="status">Loading locked resources…</p>
      ) : resources.data?.rows.length ? (
        resources.data.rows.map((row) => (
          <div className="record" key={row.id}>
            <div>
              <strong>{row.name}</strong>
              <small>
                {row.kind}
                {row.parent && ` · ${row.parent}`}
              </small>
            </div>
            <button className="secondary" onClick={() => choose(row)}>
              Keep instead
            </button>
          </div>
        ))
      ) : (
        <p>No swappable locked resources.</p>
      )}
      <div className="directory-actions">
        <button
          className="secondary"
          disabled={page === 0 || resources.loading}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        <button
          className="secondary"
          disabled={!resources.data || (page + 1) * 25 >= resources.data.total || resources.loading}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(undefined)} />}
    </section>
  );
}
