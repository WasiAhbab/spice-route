"use client";

import { useState, type FormEvent } from "react";
import { request } from "@/lib/api";
import { useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import type { CatalogItem } from "./catalog-dialogs";

type PairActivity = {
  item_name: string;
  companion_name: string;
  impressions: number;
  accepted: number;
  acceptance_percent: number | null;
};

export function CatalogPairings({
  restaurant,
  branch,
  items,
}: {
  restaurant: string;
  branch: string;
  items: CatalogItem[];
}) {
  const activity = useWorkspaceQuery<PairActivity[]>(
    branch ? `/menu/restaurants/${restaurant}/recommendation-analytics?branchId=${branch}` : null,
  );
  const [item, setItem] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setError("");
    setStatus("");
    setBusy(true);
    try {
      await request(`/menu/restaurants/${restaurant}/pairings`, undefined, "POST", data);
      form.reset();
      setItem("");
      setStatus("Pairing saved.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the pairing.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="catalog-pairing-grid">
      {items.length > 1 && (
        <section className="panel">
          <h2>Curated pairings</h2>
          <p className="muted">Suggest a side or drink when a guest adds a particular item.</p>
          <form onSubmit={save}>
            <label>
              When a guest chooses
              <select
                name="itemId"
                required
                value={item}
                onChange={(event) => setItem(event.target.value)}
              >
                <option value="">Choose an item</option>
                {items.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Also suggest
              <select key={item} name="companionItemId" required>
                <option value="">Choose a pairing</option>
                {items
                  .filter((entry) => entry.id !== item)
                  .map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Suggestion note
              <input name="label" defaultValue="Pairs well" maxLength={100} />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {status && <p role="status">{status}</p>}
            <button disabled={busy}>{busy ? "Saving…" : "Save pairing"}</button>
          </form>
        </section>
      )}
      {branch && (
        <section className="panel">
          <h2>Pairing activity</h2>
          <p className="muted">Suggestions shown and added at this branch.</p>
          {activity.error ? (
            <p role="alert">
              {activity.error} <button onClick={activity.retry}>Retry</button>
            </p>
          ) : activity.loading && !activity.data ? (
            <p role="status">Loading activity…</p>
          ) : activity.data?.length ? (
            <ul className="catalog-activity">
              {activity.data.map((row) => (
                <li key={`${row.item_name}:${row.companion_name}`}>
                  <strong>
                    {row.item_name} → {row.companion_name}
                  </strong>
                  <small>
                    {row.accepted} added · {row.impressions} shown
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No suggestion activity yet.</p>
          )}
        </section>
      )}
    </div>
  );
}
