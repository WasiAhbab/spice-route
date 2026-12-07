"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Copy,
  PencilLine,
  RefreshCw,
  Search,
  SearchX,
  ShieldOff,
  X,
} from "lucide-react";
import { ApiError, request } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { initials } from "@/features/dashboard/components/workspace-identity";
import { AdminBadge, adminLabel, adminMoney, adminNumber, AdminStatus } from "./admin-display";
import { adminSections, type DirectorySection } from "./admin-navigation";

export type AdminRow = {
  id: string;
  name: string;
  active?: boolean;
  [key: string]: string | number | boolean | null | undefined;
};
export type AdminAction = "rename" | "toggle" | "verify";
type Page = { rows: AdminRow[]; total: number; page: number; size: number };

const directories = {
  owners: {
    title: "Owner directory",
    search: "Search by name or email",
    statusTitle: "Account status",
    filters: ["ACTIVE", "SUSPENDED"],
    columns: [
      ["name", "Owner"],
      ["email", "Account email"],
      ["plan", "Plan"],
      ["lifecycle", "Lifecycle"],
      ["restaurants", "Restaurants"],
      ["active", "Account"],
    ],
  },
  restaurants: {
    title: "Restaurant directory",
    search: "Search by restaurant or owner",
    statusTitle: "Platform access",
    filters: ["ACTIVE", "SUSPENDED"],
    columns: [
      ["name", "Restaurant"],
      ["owner_name", "Owner"],
      ["branches", "Branches"],
      ["tables", "Tables"],
      ["managers", "Managers"],
      ["active", "Access"],
      ["archived", "Archive"],
      ["usable", "Plan access"],
    ],
  },
  subscriptions: {
    title: "Subscription directory",
    search: "Search by owner or plan",
    statusTitle: "Lifecycle",
    filters: ["FREE", "ACTIVE", "GRACE", "EXPIRED"],
    columns: [
      ["name", "Owner"],
      ["plan", "Plan"],
      ["lifecycle", "Lifecycle"],
      ["expires_at", "Paid expiry"],
      ["grace_ends_at", "Grace ends"],
    ],
  },
  payments: {
    title: "Sandbox transactions",
    search: "Search by owner or reference",
    statusTitle: "Payment status",
    filters: ["PAID", "PENDING", "FAILED", "CANCELLED", "REVIEW_REQUIRED"],
    columns: [
      ["name", "Owner"],
      ["id", "Reference"],
      ["plan", "Plan"],
      ["amount", "Test amount"],
      ["status", "Status"],
      ["created_at", "Created"],
    ],
  },
  notices: {
    title: "Renewal delivery",
    search: "Search by owner or notice",
    statusTitle: "Delivery status",
    filters: ["PENDING", "SENT", "SUPERSEDED"],
    columns: [
      ["name", "Owner"],
      ["expires_at", "Paid expiry"],
      ["milestone", "Notice"],
      ["status", "Delivery"],
      ["attempts", "Attempts"],
      ["sent_at", "Sent"],
    ],
  },
  activity: {
    title: "Administrator activity",
    search: "Search by administrator or reference",
    statusTitle: "Action type",
    filters: ["TOGGLE_ACCESS", "RENAME", "VERIFY_PAYMENT"],
    columns: [
      ["name", "Administrator"],
      ["action", "Action"],
      ["target_type", "Target type"],
      ["target_id", "Reference"],
      ["created_at", "Time"],
    ],
  },
} as const;

const timeZone = "Asia/Dhaka";
const dateOnly = new Intl.DateTimeFormat("en-BD", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone,
});
const timeOnly = new Intl.DateTimeFormat("en-BD", { hour: "numeric", minute: "2-digit", timeZone });
const noticeNames: Readonly<Record<string, string>> = {
  "-3": "Expiry reminder",
  "1": "Payment overdue",
  "3": "Grace period reminder",
  "7": "Final renewal notice",
};
const numeric = new Set(["restaurants", "branches", "tables", "managers", "attempts", "amount"]);

function RecordValue({ keyName, row }: { keyName: string; row: AdminRow }) {
  const value = row[keyName];
  const toast = useToast();
  if (value == null || value === "") return <span className="admin-empty-value">—</span>;
  if (keyName === "active") return <AdminStatus value={value ? "ACTIVE" : "SUSPENDED"} />;
  if (keyName === "archived")
    return (
      <AdminBadge tone={value ? "amber" : "neutral"}>{value ? "Archived" : "Current"}</AdminBadge>
    );
  if (keyName === "usable")
    return (
      <AdminBadge tone={value ? "green" : "neutral"}>
        {value ? "Available" : "Unavailable"}
      </AdminBadge>
    );
  if (["status", "lifecycle", "plan", "action"].includes(keyName)) {
    const result = keyName === "status" && value === "PENDING" && Number(row.attempts) >= 5;
    return result ? (
      <AdminBadge tone="red">Delivery failed</AdminBadge>
    ) : (
      <AdminStatus value={String(value)} />
    );
  }
  if (keyName === "amount")
    return <strong className="admin-amount">{adminMoney(Number(value))}</strong>;
  if (keyName === "milestone") return noticeNames[String(value)] ?? String(value);
  if (typeof value === "number") return adminNumber(value);
  if (keyName.endsWith("_at") && typeof value === "string") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime()))
      return (
        <time className="admin-date" dateTime={date.toISOString()}>
          <span>{dateOnly.format(date)}</span>
          <small>{timeOnly.format(date)}</small>
        </time>
      );
  }
  if (keyName === "target_id" || keyName === "id") {
    const ref = String(value);
    return (
      <span className="admin-reference">
        <code title={ref}>{ref.length > 13 ? `${ref.slice(0, 7)}…${ref.slice(-4)}` : ref}</code>
        <button
          type="button"
          className="admin-icon-control"
          aria-label={`Copy reference ${ref}`}
          title="Copy reference"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(ref);
              toast("Reference copied");
            } catch {
              toast("Could not copy the reference", "error");
            }
          }}
        >
          <Copy size={14} aria-hidden="true" />
        </button>
      </span>
    );
  }
  return keyName === "target_type" ? adminLabel(String(value)) : String(value);
}

export function AdminDirectory({
  section,
  revision,
  initialStatus,
  manage,
  onSessionExpired,
}: {
  section: DirectorySection;
  revision: number;
  initialStatus: string;
  manage: (row: AdminRow, action: AdminAction) => void;
  onSessionExpired: () => void;
}) {
  const descriptor = directories[section];
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(
    (descriptor.filters as readonly string[]).includes(initialStatus) ? initialStatus : "",
  );
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ query: string; data?: Page; error: string }>();
  const [refreshing, setRefreshing] = useState(false);
  const query = new URLSearchParams({
    section,
    search: search.trim(),
    status,
    page: String(page),
  }).toString();
  const data = result?.query === query ? result.data : undefined;
  const error = result?.query === query ? result.error : "";
  const loading = refreshing || result?.query !== query;
  const editable = section === "owners" || section === "restaurants";
  const actions = editable || section === "payments";
  const Icon = adminSections[section].Icon;

  useEffect(() => {
    const controller = new AbortController();
    setRefreshing(true);
    const timer = setTimeout(async () => {
      try {
        const data = await request<Page>(
          `/manage/admin/platform/directory?${query}`,
          undefined,
          "GET",
          undefined,
          {},
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const last = Math.max(0, Math.ceil(data.total / data.size) - 1);
        if (page > last) setPage(last);
        else setResult({ query, data, error: "" });
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof ApiError && (failure.status === 401 || failure.status === 403)) {
          onSessionExpired();
          return;
        }
        setResult({
          query,
          error: failure instanceof Error ? failure.message : "Unable to load records.",
        });
      } finally {
        if (!controller.signal.aborted) setRefreshing(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, page, revision, retry, onSessionExpired]);

  function resetFilters() {
    setSearch("");
    setStatus("");
    setPage(0);
  }

  return (
    <section className="admin-panel admin-directory" aria-labelledby="admin-directory-title">
      <header className="admin-directory-heading">
        <div>
          <h2 id="admin-directory-title">{descriptor.title}</h2>
          {section === "notices" && (
            <p>Pending notices include delivery failures after five attempts.</p>
          )}
          {section === "activity" && <p>Timestamps are shown in Dhaka time.</p>}
        </div>
        {section === "payments" && <AdminBadge tone="amber">Sandbox</AdminBadge>}
        {section !== "payments" && data && (
          <AdminBadge>
            {adminNumber(data.total)} {data.total === 1 ? "record" : "records"}
          </AdminBadge>
        )}
      </header>
      <div className="admin-filters">
        <label className="admin-search-filter">
          Search
          <span className="admin-search-field">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              value={search}
              maxLength={120}
              placeholder={descriptor.search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
            />
          </span>
        </label>
        <label>
          {descriptor.statusTitle}
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(0);
            }}
          >
            <option value="">All</option>
            {descriptor.filters.map((value) => (
              <option value={value} key={value}>
                {adminLabel(value)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="admin-control"
          disabled={loading}
          onClick={() => setRetry((value) => value + 1)}
        >
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </button>
        {(search || status) && (
          <button type="button" className="admin-plain-control" onClick={resetFilters}>
            <X size={15} aria-hidden="true" /> Clear filters
          </button>
        )}
      </div>
      <div className="admin-directory-body" aria-busy={loading}>
        {error ? (
          <div className="admin-table-state" role="alert">
            <span className="admin-metric-icon">
              <RefreshCw size={22} aria-hidden="true" />
            </span>
            <h3>Couldn’t load records</h3>
            <p>{error}</p>
            <button
              type="button"
              className="admin-control"
              onClick={() => setRetry((value) => value + 1)}
            >
              Try again
            </button>
          </div>
        ) : !data && loading ? (
          <div className="admin-table-placeholder" role="status" aria-label="Loading records">
            {[0, 1, 2].map((line) => (
              <span className="admin-skeleton" key={line} />
            ))}
          </div>
        ) : !data?.rows.length ? (
          <div className="admin-table-state" role="status">
            <span className="admin-metric-icon">
              {search || status ? (
                <SearchX size={22} aria-hidden="true" />
              ) : (
                <Icon size={22} aria-hidden="true" />
              )}
            </span>
            <h3>{search || status ? "No matching records" : "No records yet"}</h3>
            {(search || status) && (
              <button type="button" className="admin-control" onClick={resetFilters}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div
            className="admin-table-wrap"
            tabIndex={0}
            role="region"
            aria-label={`${descriptor.title} results`}
          >
            <table className="admin-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  {descriptor.columns.map(([key, label]) => (
                    <th key={key} scope="col" role="columnheader" data-numeric={numeric.has(key)}>
                      {label}
                    </th>
                  ))}
                  {actions && (
                    <th scope="col" role="columnheader">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {data.rows.map((row) => {
                  const verify =
                    section === "payments" &&
                    row.status !== "PAID" &&
                    row.status !== "REVIEW_REQUIRED";
                  return (
                    <tr role="row" key={row.id}>
                      <th scope="row" role="rowheader">
                        <span className="admin-table-person">
                          <span className="admin-avatar" aria-hidden="true">
                            {initials(row.name)}
                          </span>
                          <strong>{row.name}</strong>
                        </span>
                      </th>
                      {descriptor.columns.slice(1).map(([key, label]) => (
                        <td key={key} role="cell" data-numeric={numeric.has(key)}>
                          <span className="admin-cell-label" aria-hidden="true">
                            {label}
                          </span>
                          <RecordValue keyName={key} row={row} />
                        </td>
                      ))}
                      {actions && (
                        <td role="cell" className="admin-table-actions">
                          {editable ? (
                            <div>
                              <button
                                type="button"
                                className="admin-control"
                                aria-label={`Edit ${row.name}`}
                                onClick={() => manage(row, "rename")}
                              >
                                <PencilLine size={15} aria-hidden="true" /> Edit
                              </button>
                              <button
                                type="button"
                                className="admin-control"
                                data-tone={row.active ? "danger" : "positive"}
                                aria-label={`${row.active ? "Suspend" : "Reactivate"} ${row.name}`}
                                onClick={() => manage(row, "toggle")}
                              >
                                {row.active ? (
                                  <ShieldOff size={15} aria-hidden="true" />
                                ) : (
                                  <CircleCheck size={15} aria-hidden="true" />
                                )}
                                {row.active ? "Suspend" : "Reactivate"}
                              </button>
                            </div>
                          ) : verify ? (
                            <button
                              type="button"
                              className="admin-control"
                              aria-label={`Verify payment ${row.id}`}
                              onClick={() => manage(row, "verify")}
                            >
                              <CircleCheck size={15} aria-hidden="true" /> Verify
                            </button>
                          ) : (
                            <span className="admin-empty-value">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {!!data?.total && (
        <nav className="admin-directory-footer" aria-label="Directory pages">
          <span>
            Showing {adminNumber(page * data.size + 1)}–
            {adminNumber(Math.min((page + 1) * data.size, data.total))} of {adminNumber(data.total)}
          </span>
          <div>
            <button
              type="button"
              className="admin-control"
              disabled={loading || page === 0}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" /> Previous
            </button>
            <button
              type="button"
              className="admin-control"
              disabled={loading || (page + 1) * data.size >= data.total}
              onClick={() => setPage(page + 1)}
            >
              Next <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </section>
  );
}
