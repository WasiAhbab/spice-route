"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Archive,
  ArrowDown,
  ArrowUpRight,
  ChevronRight,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Store,
  Users,
} from "lucide-react";
import type { Subscription } from "@/features/billing/types";
import type { Overview, Row } from "../types";
import { archiveLocation, createLocation, editLocation, guestBranding } from "./location-dialogs";
import { ResourceDialog, type DialogSpec } from "./resource-dialog";
import { initials } from "./workspace-identity";
import "../styles/restaurant-directory.css";

function locationStatus(row: Row) {
  if (row.archived) return "Archived";
  if (row.active === false) return "Suspended";
  if (row.usable === false) return "Plan locked";
  return "Active";
}

function LocationStatus({ row }: { row: Row }) {
  const status = locationStatus(row);
  return (
    <span className="restaurant-status" data-active={status === "Active"}>
      {status}
    </span>
  );
}

function LocationCapacity({ title, used, limit }: { title: string; used: number; limit: number }) {
  return (
    <div className="restaurant-capacity" data-full={used >= limit}>
      <div>
        <span>{title}</span>
        <strong>
          {used} of {limit} used
        </strong>
      </div>
      {limit > 0 && <progress aria-label={title} value={Math.min(used, limit)} max={limit} />}
    </div>
  );
}

function ArchiveAction({
  row,
  kind,
  onClick,
}: {
  row: Row;
  kind: "restaurant" | "branch";
  onClick: () => void;
}) {
  const Icon = row.archived ? RotateCcw : Archive;
  return (
    <button
      type="button"
      className="restaurant-action"
      data-danger={!row.archived}
      onClick={onClick}
    >
      <Icon size={15} aria-hidden="true" /> {row.archived ? "Restore" : "Archive"} {kind}
    </button>
  );
}

function BranchCard({
  branch,
  owner,
  usable,
  onOpen,
  onEdit,
  onArchive,
}: {
  branch: Row;
  owner: boolean;
  usable: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const linksAvailable = usable && locationStatus(branch) === "Active";
  return (
    <article className="restaurant-branch" data-motion="enter">
      <header className="restaurant-branch-heading">
        <span className="restaurant-branch-icon">
          <MapPin size={21} aria-hidden="true" />
        </span>
        <div>
          <h4>{branch.name}</h4>
          {branch.address && <p>{branch.address}</p>}
        </div>
        <LocationStatus row={branch} />
      </header>
      {linksAvailable && (
        <nav className="restaurant-branch-links" aria-label={`${branch.name} tools`}>
          <Link href="/dashboard/tables" onClick={onOpen}>
            <QrCode size={17} aria-hidden="true" /> Tables &amp; QR
            <ArrowUpRight className="restaurant-link-arrow" size={14} aria-hidden="true" />
          </Link>
          {owner && (
            <Link href="/dashboard/managers" onClick={onOpen}>
              <Users size={17} aria-hidden="true" /> Managers
              <ArrowUpRight className="restaurant-link-arrow" size={14} aria-hidden="true" />
            </Link>
          )}
        </nav>
      )}
      {owner && (
        <footer className="restaurant-branch-actions">
          <button type="button" className="restaurant-action" onClick={onEdit}>
            <Pencil size={15} aria-hidden="true" /> Edit branch
          </button>
          <ArchiveAction row={branch} kind="branch" onClick={onArchive} />
        </footer>
      )}
    </article>
  );
}

export function RestaurantPanel({
  overview,
  restaurant,
  owner,
  capacity,
  loading,
  error,
  retry,
  refresh,
  onOpenBranch,
}: {
  overview: Overview;
  restaurant: string;
  owner: boolean;
  capacity?: Subscription;
  loading: boolean;
  error: string;
  retry: () => void;
  refresh: () => Promise<void>;
  onOpenBranch: (id: string) => void;
}) {
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);

  const branchesByRestaurant = new Map<string, Row[]>();
  for (const branch of overview.branches) {
    if (!branch.restaurant_id) continue;
    const list = branchesByRestaurant.get(branch.restaurant_id) ?? [];
    list.push(branch);
    branchesByRestaurant.set(branch.restaurant_id, list);
  }
  const term = search.trim().toLowerCase();
  const restaurants = overview.restaurants.filter(
    (row) => (archived || !row.archived) && row.name.toLowerCase().includes(term),
  );
  const scopedRestaurant = restaurants.find((row) => row.id === restaurant);
  const hasOpenBranch = (row: Row) =>
    locationStatus(row) === "Active" &&
    branchesByRestaurant.get(row.id)?.some((branch) => locationStatus(branch) === "Active");
  const chosen =
    restaurants.find((row) => row.id === selected) ??
    (scopedRestaurant && hasOpenBranch(scopedRestaurant) ? scopedRestaurant : undefined) ??
    restaurants.find(hasOpenBranch) ??
    scopedRestaurant ??
    restaurants[0];
  const branches = chosen ? (branchesByRestaurant.get(chosen.id) ?? []) : [];
  const visibleBranches = branches.filter((branch) => archived || !branch.archived);
  const branchUsage = branches.filter((branch) => !branch.archived).length;
  const full = Boolean(capacity && capacity.restaurantsUsed >= capacity.restaurantLimit);
  const branchLimitReached = Boolean(capacity && branchUsage >= capacity.branchLimit);
  const restaurantActive = Boolean(chosen && locationStatus(chosen) === "Active");
  const ready = !loading && !error;

  function addRestaurant() {
    setDialog(
      createLocation(refresh, (id) => {
        setSearch("");
        setSelected(id);
      }),
    );
  }

  return (
    <div className="restaurant-page">
      <header className="restaurant-cover" data-motion="enter">
        <div className="restaurant-cover-media">
          <Image src="/images/bistro-before-service.webp" alt="" fill unoptimized loading="eager" />
        </div>
        <div className="restaurant-cover-copy">
          <h1>Restaurants</h1>
          <p>Choose a restaurant to view its branches.</p>
        </div>
      </header>

      {!ready ? (
        <div className="panel restaurant-empty" role={error ? "alert" : "status"}>
          <p>{error || "Loading restaurants…"}</p>
          {error && (
            <button type="button" className="secondary" onClick={retry}>
              Retry directory
            </button>
          )}
        </div>
      ) : (
        <div className="restaurant-directory">
          <section
            className="panel restaurant-directory-index"
            aria-labelledby="restaurant-directory-title"
            data-motion="enter"
          >
            <div className="restaurant-index-heading">
              <div>
                <h2 id="restaurant-directory-title">Directory</h2>
                <span className="restaurant-count" aria-live="polite">
                  {restaurants.length} {restaurants.length === 1 ? "restaurant" : "restaurants"}
                </span>
              </div>
              {owner && (
                <button
                  type="button"
                  data-tutorial="restaurant"
                  disabled={full}
                  onClick={addRestaurant}
                >
                  <Plus size={16} aria-hidden="true" /> Add restaurant
                </button>
              )}
            </div>

            <label className="restaurant-directory-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search restaurants"
                placeholder="Search restaurants"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>

            {restaurants.length ? (
              <ul className="restaurant-index-list">
                {restaurants.map((row) => {
                  const count =
                    branchesByRestaurant.get(row.id)?.filter((branch) => !branch.archived).length ??
                    0;
                  const status = locationStatus(row);
                  return (
                    <li key={row.id}>
                      <button
                        type="button"
                        className="restaurant-index-option"
                        aria-pressed={chosen?.id === row.id}
                        aria-controls="restaurant-details"
                        onClick={() => setSelected(row.id)}
                      >
                        <span className="restaurant-index-monogram" aria-hidden="true">
                          {initials(row.name)}
                        </span>
                        <span>
                          <strong>{row.name}</strong>
                          <small>
                            {count} {count === 1 ? "branch" : "branches"}
                            {status !== "Active" && ` · ${status}`}
                          </small>
                        </span>
                        <ChevronRight size={17} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="restaurant-no-results">
                {term ? "No matching restaurants" : "No restaurants to show"}
              </p>
            )}

            {chosen && (
              <a className="restaurant-jump" href="#restaurant-branches">
                Jump to branches <ArrowDown size={14} aria-hidden="true" />
              </a>
            )}
            {owner && (
              <label className="check-inline restaurant-archive-filter">
                <input
                  type="checkbox"
                  checked={archived}
                  onChange={(event) => setArchived(event.target.checked)}
                />
                Include archived locations
              </label>
            )}
            {capacity && (
              <LocationCapacity
                title="Restaurant capacity"
                used={capacity.restaurantsUsed}
                limit={capacity.restaurantLimit}
              />
            )}
          </section>

          {chosen ? (
            <section
              id="restaurant-details"
              className="restaurant-details"
              aria-labelledby="selected-restaurant-title"
              tabIndex={-1}
            >
              <div className="restaurant-detail-content" key={chosen.id}>
                <header className="restaurant-detail-heading">
                  <div className="restaurant-detail-top">
                    <div className="restaurant-detail-title">
                      <h2 id="selected-restaurant-title">{chosen.name}</h2>
                      <LocationStatus row={chosen} />
                    </div>
                    {owner && restaurantActive && (
                      <button
                        type="button"
                        data-tutorial="branch"
                        disabled={branchLimitReached}
                        onClick={() => setDialog(createLocation(refresh, undefined, chosen.id))}
                      >
                        <Plus size={16} aria-hidden="true" /> Add branch
                      </button>
                    )}
                  </div>
                  {owner && (
                    <div className="restaurant-detail-actions">
                      <button
                        type="button"
                        className="restaurant-action"
                        onClick={() => setDialog(editLocation(chosen, "restaurants", refresh))}
                      >
                        <Pencil size={15} aria-hidden="true" /> Edit details
                      </button>
                      <button
                        type="button"
                        className="restaurant-action"
                        data-tutorial="guest-form"
                        onClick={() => setDialog(guestBranding(chosen, refresh))}
                      >
                        <MessageSquare size={15} aria-hidden="true" /> Guest form
                      </button>
                      <ArchiveAction
                        row={chosen}
                        kind="restaurant"
                        onClick={() => setDialog(archiveLocation(chosen, "restaurants", refresh))}
                      />
                    </div>
                  )}
                </header>

                <section
                  id="restaurant-branches"
                  className="restaurant-branches"
                  aria-labelledby="restaurant-branches-title"
                  tabIndex={-1}
                >
                  <div className="restaurant-branches-toolbar">
                    <h3 id="restaurant-branches-title">
                      Branches{" "}
                      <span className="restaurant-branch-count">{visibleBranches.length}</span>
                    </h3>
                    {capacity && restaurantActive && (
                      <LocationCapacity
                        title="Branch capacity"
                        used={branchUsage}
                        limit={capacity.branchLimit}
                      />
                    )}
                  </div>
                  {visibleBranches.length ? (
                    <div className="restaurant-branch-grid">
                      {visibleBranches.map((branch) => (
                        <BranchCard
                          key={branch.id}
                          branch={branch}
                          owner={owner}
                          usable={restaurantActive}
                          onOpen={() => onOpenBranch(branch.id)}
                          onEdit={() => setDialog(editLocation(branch, "branches", refresh))}
                          onArchive={() => setDialog(archiveLocation(branch, "branches", refresh))}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="restaurant-empty">
                      <MapPin size={27} aria-hidden="true" />
                      <strong>{branches.length ? "No branches to show" : "No branches yet"}</strong>
                      {owner && restaurantActive && !branchLimitReached && (
                        <p>Add a branch for {chosen.name} to set up tables and manager access.</p>
                      )}
                    </div>
                  )}
                </section>
              </div>
            </section>
          ) : (
            <div id="restaurant-details" className="panel restaurant-empty">
              <Store size={28} aria-hidden="true" />
              <h2>{term ? "Try another search" : "Your restaurants will appear here"}</h2>
              {term && (
                <button type="button" className="secondary" onClick={() => setSearch("")}>
                  Clear search
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(null)} />}
    </div>
  );
}
