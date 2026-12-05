"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ChartNoAxesColumnIncreasing,
  Check,
  Link2,
  Pencil,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { request } from "@/lib/api";
import { useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { money } from "../order-model";
import { CategoryArt, categoryName, groupMenuItems } from "./menu-categories";
import type { CatalogItem } from "./catalog-dialogs";
import { MenuPhoto } from "./menu-photo";

type PairActivity = {
  item_id: string;
  companion_id: string;
  item_name: string;
  companion_name: string;
  impressions: number;
  accepted: number;
};
type SavedSuggestion = { companion_item_id: string; label: string };
type Suggestions = { saved: SavedSuggestion[]; suggestedItemIds: string[] };
const defaultNote = "Pairs well";

function PairPhoto({ item }: { item: CatalogItem }) {
  return (
    <MenuPhoto
      version={item.photo_version}
      size="thumbnail"
      fallback={<CategoryArt name={`${item.name} ${item.category}`} />}
    />
  );
}

function ItemOptions({ items }: { items: CatalogItem[] }) {
  return Array.from(groupMenuItems(items), ([category, group]) => (
    <optgroup key={category} label={category}>
      {group.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </optgroup>
  ));
}

function ItemPreview({ item, stock }: { item: CatalogItem; stock: boolean }) {
  return (
    <span className="suggestion-item-preview">
      <PairPhoto item={item} />
      <span>
        <strong>{item.name}</strong>
        <small>
          {categoryName(item.category)} · {money(item.price)}
        </small>
      </span>
      {stock && !item.available && <span className="suggestion-stock">Out of stock here</span>}
    </span>
  );
}

function SuggestionEditor({
  path,
  main,
  items,
  branchReady,
}: {
  path: string;
  main: CatalogItem;
  items: CatalogItem[];
  branchReady: boolean;
}) {
  const listing = useWorkspaceQuery<Suggestions>(`${path}?itemId=${main.id}`, true);
  const [companionId, setCompanionId] = useState("");
  const [note, setNote] = useState(defaultNote);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const changing = useRef(false);
  const companion = items.find((item) => item.id === companionId && item.id !== main.id);
  const saved = new Map(listing.data?.saved.map((entry) => [entry.companion_item_id, entry]));
  const available = items.filter((item) => item.id !== main.id && !saved.has(item.id));
  const quickIds = new Set(listing.data?.suggestedItemIds);
  const matches = available.filter((item) => quickIds.has(item.id));

  function choose(id: string) {
    setCompanionId(id);
    setNote(saved.get(id)?.label ?? defaultNote);
    setMessage("");
    setError("");
  }

  async function change(item: CatalogItem, remove = false) {
    if (changing.current) return;
    changing.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (remove) await request(`${path}/${main.id}/${item.id}`, undefined, "DELETE");
      else
        await request(path, undefined, "POST", {
          itemId: main.id,
          companionItemId: item.id,
          label: note,
        });
      listing.retry();
      choose("");
      setMessage(
        remove ? `Removed ${item.name} for ${main.name}.` : `Saved ${item.name} for ${main.name}.`,
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the suggestion.");
    } finally {
      setBusy(false);
      changing.current = false;
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (companion) void change(companion);
  }

  return (
    <div className="suggestion-editor">
      <div className="suggestion-source">
        <ItemPreview item={main} stock={branchReady} />
      </div>
      {listing.error && (
        <p className="error" role="alert">
          {listing.error}{" "}
          <button type="button" onClick={listing.retry}>
            Retry
          </button>
        </p>
      )}
      {listing.loading && !listing.data && (
        <p className="muted" role="status">
          Finding matches…
        </p>
      )}
      <form onSubmit={save}>
        <fieldset className="suggestion-fields" disabled={!listing.data || busy || listing.loading}>
          <legend>2. Choose what to suggest</legend>
          {!!matches.length && (
            <div className="suggestion-shortlist" aria-label={`Suggested matches for ${main.name}`}>
              <p>
                <Sparkles size={15} aria-hidden="true" /> Good matches for {main.name}
              </p>
              <div>
                {matches.map((item) => (
                  <button
                    type="button"
                    className="suggestion-match"
                    key={item.id}
                    aria-pressed={companionId === item.id}
                    onClick={() => choose(item.id)}
                  >
                    <PairPhoto item={item} />
                    <span>
                      <strong>{item.name}</strong>
                      <small>
                        {branchReady && !item.available ? "Out of stock here" : money(item.price)}
                      </small>
                    </span>
                    {companionId === item.id ? (
                      <Check size={16} aria-hidden="true" />
                    ) : (
                      <Plus size={16} aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label>
            Match from your menu
            <select value={companion?.id ?? ""} onChange={(event) => choose(event.target.value)}>
              <option value="">
                {matches.length
                  ? "Pick a match above or browse all items"
                  : "Choose a side, drink, or another item"}
              </option>
              <ItemOptions items={available} />
              {companion && saved.has(companion.id) && (
                <option value={companion.id}>{companion.name} (saved)</option>
              )}
            </select>
          </label>
          {companion && (
            <div className="suggestion-preview" key={companion.id}>
              <div className="suggestion-preview-title">
                <ArrowRight size={16} aria-hidden="true" />
                <strong>Guest preview</strong>
              </div>
              <div className="suggestion-preview-pair">
                <ItemPreview item={main} stock={false} />
                <Plus size={17} aria-hidden="true" />
                <ItemPreview item={companion} stock={false} />
              </div>
              <label>
                Guest note <small>Optional</small>
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={100}
                  placeholder="e.g. A chilled drink to go with your meal"
                />
              </label>
              {branchReady && !companion.available && (
                <p>This suggestion appears at this branch when the item is back in stock.</p>
              )}
            </div>
          )}
          <button className="suggestion-save" type="submit" disabled={!companion}>
            {saved.has(companionId) ? (
              <Check size={17} aria-hidden="true" />
            ) : (
              <Plus size={17} aria-hidden="true" />
            )}
            {busy ? "Saving…" : saved.has(companionId) ? "Update suggestion" : "Save suggestion"}
          </button>
        </fieldset>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="suggestion-status" role="status">
          <Check size={17} aria-hidden="true" /> {message}
        </p>
      )}
      {listing.data && (
        <div className="suggestion-saved">
          <h3>Saved for {main.name}</h3>
          {saved.size === 0 ? (
            <p className="muted">Your saved suggestions for this dish will appear here.</p>
          ) : (
            <ul>
              {items
                .filter((item) => saved.has(item.id))
                .map((item) => (
                  <li key={item.id}>
                    <PairPhoto item={item} />
                    <span>
                      <strong>{item.name}</strong>
                      <small>{saved.get(item.id)?.label}</small>
                    </span>
                    <button
                      type="button"
                      className="secondary"
                      aria-label={`Edit suggestion for ${item.name}`}
                      disabled={busy || listing.loading}
                      onClick={() => choose(item.id)}
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="secondary suggestion-remove"
                      aria-label={`Remove ${item.name} from ${main.name} suggestions`}
                      disabled={busy || listing.loading}
                      onClick={() => void change(item, true)}
                    >
                      <X size={17} aria-hidden="true" />
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function SuggestionActivity({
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
  const byId = new Map(items.map((item) => [item.id, item]));
  return (
    <section className="suggestion-activity" aria-labelledby="suggestion-activity-title">
      <span className="suggestion-mark">
        <ChartNoAxesColumnIncreasing size={20} aria-hidden="true" />
      </span>
      <h2 id="suggestion-activity-title">Guest activity</h2>
      <p className="muted">See what guests were shown and what they added at this branch.</p>
      {activity.error ? (
        <p role="alert">
          {activity.error}{" "}
          <button type="button" onClick={activity.retry}>
            Retry
          </button>
        </p>
      ) : activity.loading && !activity.data ? (
        <p role="status">Loading activity…</p>
      ) : activity.data?.length ? (
        <ul>
          {activity.data.map((row) => {
            const companion = byId.get(row.companion_id);
            return (
              <li key={`${row.item_id}:${row.companion_id}`}>
                {companion && <PairPhoto item={companion} />}
                <span>
                  <small>With {row.item_name}</small>
                  <strong>{row.companion_name}</strong>
                </span>
                <span className="suggestion-count">
                  <strong>{row.accepted} added</strong>
                  <small>{row.impressions} shown</small>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="suggestion-empty">
          No activity yet. It will appear after guests see suggestions.
        </p>
      )}
    </section>
  );
}

export function CatalogPairings({
  restaurant,
  branch,
  items,
  itemId,
  onItemChange,
  branchReady,
}: {
  restaurant: string;
  branch: string;
  items: CatalogItem[];
  itemId: string;
  onItemChange: (id: string) => void;
  branchReady: boolean;
}) {
  const main = items.find((item) => item.id === itemId);
  return (
    <div className="catalog-suggestions" id="menu-suggestions">
      <section className="suggestion-builder" aria-labelledby="menu-suggestions-title">
        <header>
          <span className="suggestion-mark">
            <Link2 size={23} aria-hidden="true" />
          </span>
          <div>
            <h2 id="menu-suggestions-title" tabIndex={-1}>
              Suggest with this item
            </h2>
            <p>Show a side or drink when a guest adds a specific item to their order.</p>
          </div>
        </header>
        <div className="suggestion-builder-body">
          {items.length < 2 ? (
            <p className="suggestion-empty">Add at least two menu items to make a suggestion.</p>
          ) : (
            <>
              <label>
                1. Choose the item guests order
                <select
                  value={main?.id ?? ""}
                  onChange={(event) => onItemChange(event.target.value)}
                >
                  <option value="">Choose an item</option>
                  <ItemOptions items={items} />
                </select>
              </label>
              {main ? (
                <SuggestionEditor
                  key={main.id}
                  path={`/menu/restaurants/${restaurant}/pairings`}
                  main={main}
                  items={items}
                  branchReady={branchReady}
                />
              ) : (
                <p className="suggestion-empty">
                  Choose a dish to see its matches and saved suggestions.
                </p>
              )}
            </>
          )}
        </div>
      </section>
      {branch && <SuggestionActivity restaurant={restaurant} branch={branch} items={items} />}
    </div>
  );
}
