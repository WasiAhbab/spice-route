"use client";

import { useEffect, useState } from "react";
import { request } from "@/lib/api";

export type DirectorySection =
  "owners" | "restaurants" | "subscriptions" | "payments" | "notices" | "activity";
export type AdminRow = {
  id: string;
  name: string;
  active?: boolean;
  [key: string]: string | number | boolean | null | undefined;
};
type Page = { rows: AdminRow[]; total: number; page: number; size: number };

const columns: Record<DirectorySection, [string, string][]> = {
  owners: [
    ["name", "Owner"],
    ["email", "Account email"],
    ["plan", "Plan"],
    ["lifecycle", "Lifecycle"],
    ["restaurants", "Restaurants"],
    ["active", "Account"],
  ],
  restaurants: [
    ["name", "Restaurant"],
    ["owner_name", "Owner"],
    ["branches", "Branches"],
    ["tables", "Tables"],
    ["managers", "Managers"],
    ["active", "Platform access"],
    ["archived", "Archived"],
    ["usable", "Within plan"],
  ],
  subscriptions: [
    ["name", "Owner"],
    ["plan", "Plan"],
    ["lifecycle", "Lifecycle"],
    ["expires_at", "Paid expiry"],
    ["grace_ends_at", "Grace ends"],
  ],
  payments: [
    ["name", "Owner"],
    ["id", "Reference"],
    ["plan", "Plan"],
    ["amount", "Test amount"],
    ["status", "Status"],
    ["created_at", "Created"],
  ],
  notices: [
    ["name", "Owner"],
    ["expires_at", "Paid expiry"],
    ["milestone", "Notice day"],
    ["status", "Delivery"],
    ["attempts", "Attempts"],
    ["sent_at", "Sent"],
  ],
  activity: [
    ["name", "Administrator"],
    ["action", "Action"],
    ["target_type", "Target type"],
    ["target_id", "Reference"],
    ["created_at", "Time"],
  ],
};

const filters: Record<DirectorySection, string[]> = {
  owners: ["ACTIVE", "SUSPENDED"],
  restaurants: ["ACTIVE", "SUSPENDED"],
  subscriptions: ["FREE", "ACTIVE", "GRACE", "EXPIRED"],
  payments: ["PAID", "PENDING", "FAILED", "CANCELLED", "REVIEW_REQUIRED"],
  notices: ["PENDING", "SENT", "SUPERSEDED"],
  activity: ["TOGGLE_ACCESS", "RENAME", "VERIFY_PAYMENT"],
};

function display(key: string, value: AdminRow[string]) {
  if (value == null) return "—";
  if (typeof value === "boolean")
    return key === "active" ? (value ? "Active" : "Suspended") : value ? "Yes" : "No";
  if (key.endsWith("_at") && typeof value === "string")
    return new Date(value).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" });
  if (key === "amount") return `৳${Number(value).toLocaleString("en-BD")}`;
  return String(value).replaceAll("_", " ");
}

export function AdminDirectory({
  section,
  revision,
  manage,
}: {
  section: DirectorySection;
  revision: number;
  manage: (row: AdminRow, action: "rename" | "toggle" | "verify") => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const editable = section === "owners" || section === "restaurants";

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ section, search, status, page: String(page) });
      request<Page>(`/manage/admin/platform/directory?${params}`)
        .then((result) => {
          if (active) setData(result);
        })
        .catch((failure) => {
          if (active)
            setError(failure instanceof Error ? failure.message : "Unable to load records");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [section, search, status, page, revision, retry]);

  return (
    <section className="panel platform-directory">
      {section === "payments" && (
        <p className="muted">
          Sandbox transactions only. Verified payments requiring reconciliation do not automatically
          extend plans.
        </p>
      )}
      {section === "notices" && (
        <p className="muted">
          Pending includes retries and unconfigured email. Five failed attempts require operator
          attention.
        </p>
      )}
      <div className="platform-filters">
        <label>
          Search
          <input
            value={search}
            maxLength={120}
            placeholder="Search records…"
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
          />
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(0);
            }}
          >
            <option value="">All statuses</option>
            {filters[section].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <button className="secondary" onClick={() => setRetry((value) => value + 1)}>
          Refresh
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : loading ? (
        <p role="status">Loading records…</p>
      ) : !data?.rows.length ? (
        <p>No matching records.</p>
      ) : (
        <div className="platform-table-wrap">
          <table className="platform-table">
            <thead>
              <tr>
                {columns[section].map(([key, label]) => (
                  <th key={key}>{label}</th>
                ))}
                {(editable || section === "payments") && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id}>
                  {columns[section].map(([key]) => (
                    <td key={key}>{display(key, row[key])}</td>
                  ))}
                  {editable && (
                    <td>
                      <div className="directory-actions">
                        <button className="secondary" onClick={() => manage(row, "rename")}>
                          Edit
                        </button>
                        <button className="secondary" onClick={() => manage(row, "toggle")}>
                          {row.active ? "Suspend" : "Reactivate"}
                        </button>
                      </div>
                    </td>
                  )}
                  {section === "payments" && (
                    <td>
                      {row.status !== "PAID" && row.status !== "REVIEW_REQUIRED" ? (
                        <button className="secondary" onClick={() => manage(row, "verify")}>
                          Verify
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="section-head platform-pagination">
        <small>{data ? `${data.total} records · Page ${page + 1}` : ""}</small>
        <div className="directory-actions">
          <button
            className="secondary"
            disabled={loading || page === 0}
            onClick={() => setPage((value) => value - 1)}
          >
            Previous
          </button>
          <button
            className="secondary"
            disabled={loading || !data || (page + 1) * data.size >= data.total}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
