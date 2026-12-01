"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Archive, Building2, MapPin, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import { archiveLocation, editLocation, guestBranding } from "./location-dialogs";
import type { Overview, Row } from "../types";
import { ResourceDialog, type DialogSpec } from "./resource-dialog";
import type { Subscription } from "@/features/billing/types";
import { CapacityNote } from "@/features/billing/components/workspace-capacity";

type AddHandler = (
  path: string,
  extra?: object,
) => (event: FormEvent<HTMLFormElement>) => Promise<void>;

export function RestaurantPanel({
  overview,
  restaurant,
  owner,
  capacity,
  busy,
  add,
  refresh,
  onOpenBranch,
}: {
  overview: Overview;
  restaurant: string;
  owner: boolean;
  capacity?: Subscription;
  busy: boolean;
  add: AddHandler;
  refresh: () => Promise<void>;
  onOpenBranch?: (id: string) => void;
}) {
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const matches = (row: Row) => row.name.toLowerCase().includes(search.trim().toLowerCase());
  const visible = (row: Row) => archived || !row.archived;
  const restaurants = overview.restaurants.filter((r) => visible(r) && matches(r));
  const chosen =
    restaurants.find((r) => r.id === selected) ||
    restaurants.find((r) => r.id === restaurant) ||
    restaurants[0];

  const branches = overview.branches.filter((b) => b.restaurant_id === chosen?.id && visible(b));
  const branchUsage = branches.filter((item) => !item.archived).length;
  const restaurantLimitReached = Boolean(
    capacity && capacity.restaurantsUsed >= capacity.restaurantLimit,
  );
  const branchLimitReached = Boolean(capacity && branchUsage >= capacity.branchLimit);
  return (
    <div className="management-area">
      <div className="directory-toolbar">
        <label className="search-field">
          <Search size={17} />
          <input
            aria-label="Search restaurants"
            placeholder="Search restaurants"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {owner && (
          <label className="check-inline">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
            />{" "}
            Include archived
          </label>
        )}
      </div>
      <div className="charts">
        <section className="panel directory-panel">
          <div className="section-head">
            <h3>Restaurants</h3>
            <span className="tag">{restaurants.length}</span>
          </div>
          {capacity && (
            <CapacityNote
              label="Workspace capacity"
              used={capacity.restaurantsUsed}
              limit={capacity.restaurantLimit}
            />
          )}
          {restaurants.length === 0 && (
            <div className="directory-empty">
              <Building2 size={28} />
              <strong>No restaurants found</strong>
              <p>Try another search or add a restaurant to begin.</p>
            </div>
          )}
          {restaurants.map((r) => (
            <article
              className={`directory-row ${chosen?.id === r.id ? "directory-selected" : ""}`}
              key={r.id}
            >
              <button
                type="button"
                className="directory-main"
                onClick={() => setSelected(r.id)}
                aria-pressed={chosen?.id === r.id}
              >
                <span className="directory-icon">
                  <Building2 size={20} />
                </span>
                <span>
                  <strong>{r.name}</strong>
                  <small>
                    {
                      overview.branches.filter((b) => b.restaurant_id === r.id && !b.archived)
                        .length
                    }{" "}
                    branches ·{" "}
                    {r.archived
                      ? "Archived"
                      : r.active === false
                        ? "Suspended"
                        : r.usable === false
                          ? "Unavailable / quota locked"
                          : "Active"}
                  </small>
                </span>
              </button>
              {owner && (
                <div className="directory-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => setDialog(editLocation(r, "restaurants", refresh))}
                  >
                    <Pencil size={15} /> Edit
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => setDialog(guestBranding(r, refresh))}
                  >
                    Guest form
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => setDialog(archiveLocation(r, "restaurants", refresh))}
                  >
                    {r.archived ? <RotateCcw size={15} /> : <Archive size={15} />}{" "}
                    {r.archived ? "Restore" : "Archive"}
                  </button>
                </div>
              )}
            </article>
          ))}
          {owner && (
            <form className="directory-add" onSubmit={add("restaurants")}>
              <label>
                Restaurant name
                <input name="name" required maxLength={120} disabled={restaurantLimitReached} />
              </label>
              <button disabled={busy || restaurantLimitReached}>
                <Plus size={16} /> Add restaurant
              </button>
            </form>
          )}
        </section>
        <section className="panel directory-panel">
          <div className="section-head">
            <div>
              <h3>Branches</h3>
              <p className="muted">{chosen?.name || "Choose a restaurant"}</p>
            </div>
            <span className="tag">{branches.length}</span>
          </div>
          {capacity && chosen && chosen.usable && (
            <CapacityNote
              label="Branches at this restaurant"
              used={branchUsage}
              limit={capacity.branchLimit}
            />
          )}
          {!branches.length && (
            <div className="directory-empty">
              <MapPin size={28} />
              <strong>No branches to display</strong>
              <p>Select a restaurant or create its first branch.</p>
            </div>
          )}
          {branches.map((b) => (
            <article className="directory-row" key={b.id}>
              <div className="directory-main">
                <span className="directory-icon">
                  <MapPin size={20} />
                </span>
                <span>
                  <strong>{b.name}</strong>
                  <small>
                    {b.archived
                      ? "Archived · "
                      : b.usable === false
                        ? "Unavailable / quota locked · "
                        : ""}
                    {b.address || "Address not added"}
                  </small>
                </span>
              </div>
              {!b.archived &&
                b.usable !== false &&
                chosen?.active !== false &&
                !chosen?.archived && (
                  <div className="directory-actions">
                    <Link
                      className="table-preview-link"
                      href="/dashboard/tables"
                      onClick={() => onOpenBranch?.(b.id)}
                    >
                      Tables &amp; QR
                    </Link>
                    {owner && (
                      <Link
                        className="table-preview-link"
                        href="/dashboard/managers"
                        onClick={() => onOpenBranch?.(b.id)}
                      >
                        Manager
                      </Link>
                    )}
                  </div>
                )}
              {owner && (
                <div className="directory-actions">
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => setDialog(editLocation(b, "branches", refresh))}
                  >
                    <Pencil size={15} /> Edit
                  </button>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => setDialog(archiveLocation(b, "branches", refresh))}
                  >
                    {b.archived ? <RotateCcw size={15} /> : <Archive size={15} />}{" "}
                    {b.archived ? "Restore" : "Archive"}
                  </button>
                </div>
              )}
            </article>
          ))}
          {owner &&
            chosen &&
            !chosen.archived &&
            chosen.active !== false &&
            chosen.usable !== false && (
              <form
                key={chosen.id}
                className="directory-add"
                onSubmit={add("branches", { restaurantId: chosen.id })}
              >
                <label>
                  Branch name
                  <input name="name" required maxLength={120} disabled={branchLimitReached} />
                </label>
                <label>
                  Address
                  <input name="address" maxLength={300} disabled={branchLimitReached} />
                </label>
                <button disabled={busy || branchLimitReached}>
                  <Plus size={16} /> Add branch
                </button>
              </form>
            )}
        </section>
      </div>
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(null)} />}
    </div>
  );
}
