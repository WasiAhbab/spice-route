"use client";

import { useRef, useState } from "react";
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  ConciergeBell,
  MapPin,
  ReceiptText,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useLayoutMotion } from "@/components/motion/use-layout-motion";
import { useLiveResource } from "@/hooks/use-live-resource";
import { useWorkspace } from "@/features/dashboard/hooks/workspace-context";
import { money, tableName } from "./order-model";
import { OrderHistoryCard, type HistoryOrder } from "./components/order-history-card";
import "./styles/order-history.css";

const localDay = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

const localTime = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  hour: "numeric",
  minute: "2-digit",
});

const filters = [
  { id: "all", label: "All orders" },
  { id: "active", label: "In service" },
  { id: "served", label: "Served" },
  { id: "cancelled", label: "Canceled" },
] as const;

type Filter = (typeof filters)[number]["id"];

function orderGroup(status: string): Exclude<Filter, "all"> {
  if (status === "SERVED") return "served";
  if (status === "CANCELLED") return "cancelled";
  return "active";
}

function HistoryResults({ branch }: { branch: string }) {
  const { data, loading, error, paused, lastUpdated, checkNow } = useLiveResource<HistoryOrder[]>(
    `/orders/branches/${branch}/history`,
    { interval: 10_000, topic: `orders:${branch}` },
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [oldestFirst, setOldestFirst] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);

  const rows = data ?? [];
  const counts = { all: rows.length, active: 0, served: 0, cancelled: 0 };
  let servedSubtotal = 0;
  for (const row of rows) {
    const group = orderGroup(row.status);
    counts[group] += 1;
    if (group === "served") servedSubtotal += Number(row.subtotal);
  }
  const terms = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matched = rows.filter((row) => {
    if (filter !== "all" && orderGroup(row.status) !== filter) return false;
    if (!terms.length) return true;
    const text = [
      row.order_token,
      row.table_label ? tableName(row.table_label) : "Counter",
      row.waiter_name,
      ...row.items.map((item) => item.name),
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  if (oldestFirst) matched.reverse();

  const groups = new Map<string, HistoryOrder[]>();
  for (const row of matched) {
    const day = localDay.format(new Date(row.created_at));
    const group = groups.get(day);
    if (group) group.push(row);
    else groups.set(day, [row]);
  }
  const layout = useLayoutMotion(matched.map((row) => row.id).join("|"));

  const metrics = [
    { label: "Recent orders", value: counts.all, Icon: ReceiptText },
    { label: "In service", value: counts.active, Icon: ConciergeBell },
    { label: "Served", value: counts.served, Icon: CheckCircle2 },
    { label: "Served subtotal", value: money(servedSubtotal), Icon: Banknote },
  ];

  async function refresh() {
    setRefreshing(true);
    try {
      await checkNow();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <>
      <div className="history-sync">
        <span data-paused={paused || !!error}>
          <i aria-hidden="true" />
          {paused || error ? "Updates paused" : "Live updates"}
        </span>
        {lastUpdated && (
          <time dateTime={new Date(lastUpdated).toISOString()}>
            Updated {localTime.format(lastUpdated)}
          </time>
        )}
        <button
          type="button"
          className="secondary history-refresh"
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          <RefreshCw size={15} aria-hidden="true" /> {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {error && (
        <p className="history-error" role="alert">
          {data ? `Could not refresh orders. ${error}` : error}
        </p>
      )}

      {loading ? (
        <div className="history-loading" role="status">
          Loading recent orders…
        </div>
      ) : (
        data && (
          <>
            <dl className="history-metrics" aria-label="Recent order totals">
              {metrics.map(({ label, value, Icon }) => (
                <div key={label}>
                  <dt>
                    <span className="history-metric-icon">
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    {label}
                  </dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {rows.length > 0 && (
              <>
                <section className="history-filters" aria-label="Order filters">
                  <div className="history-query">
                    <div className="history-search">
                      <label htmlFor="history-search" className="motion-sr-status">
                        Search orders
                      </label>
                      <Search size={19} aria-hidden="true" />
                      <input
                        ref={searchField}
                        id="history-search"
                        type="search"
                        placeholder="Find an order, table, waiter, or item"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                      {search && (
                        <button
                          type="button"
                          aria-label="Clear search"
                          onClick={() => {
                            setSearch("");
                            searchField.current?.focus();
                          }}
                        >
                          <X size={17} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <label className="history-sort">
                      <span className="motion-sr-status">Sort orders</span>
                      <select
                        value={oldestFirst ? "oldest" : "newest"}
                        onChange={(event) => setOldestFirst(event.target.value === "oldest")}
                      >
                        <option value="newest">Newest first</option>
                        <option value="oldest">Oldest first</option>
                      </select>
                    </label>
                  </div>
                  <div className="history-filter-row">
                    <div className="history-filter-buttons" role="group" aria-label="Order status">
                      {filters.map(({ id, label }) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={filter === id}
                          onClick={() => setFilter(id)}
                        >
                          {label} <span aria-hidden="true">{counts[id]}</span>
                        </button>
                      ))}
                    </div>
                    <p className="history-result-count" role="status">
                      {matched.length === rows.length
                        ? `${rows.length} ${rows.length === 1 ? "order" : "orders"}`
                        : `${matched.length} of ${rows.length} orders`}
                    </p>
                  </div>
                </section>
                <div className="history-date-groups" ref={layout}>
                  {[...groups].map(([day, orders]) => (
                    <section className="history-date-group" key={day} aria-label={day}>
                      <h3>
                        <CalendarDays size={17} aria-hidden="true" /> {day}
                      </h3>
                      <div className="history-date-orders">
                        {orders.map((order) => (
                          <OrderHistoryCard order={order} key={order.id} />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </>
            )}
            {matched.length === 0 && (
              <section className="history-empty">
                <ClipboardList size={25} aria-hidden="true" />
                <h3>{rows.length ? "No matching orders" : "No orders yet"}</h3>
                <p>
                  {rows.length
                    ? "Try another search or clear the filters."
                    : "Guest and staff orders for this branch will appear here."}
                </p>
                {rows.length > 0 && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setSearch("");
                      setFilter("all");
                      searchField.current?.focus();
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </section>
            )}
            {rows.length === 100 && (
              <p className="history-window-note">Showing the latest 100 orders for this branch.</p>
            )}
          </>
        )
      )}
    </>
  );
}

export function OrderHistoryWorkspace() {
  const { overview, branch, chooseBranch } = useWorkspace();

  return (
    <section className="order-history" aria-label="Branch order history">
      <header className="history-scope">
        <span className="history-scope-icon">
          <MapPin size={21} aria-hidden="true" />
        </span>
        <label className="history-branch">
          Branch
          <select value={branch} onChange={(event) => chooseBranch(event.target.value)}>
            {!overview.branches.length && <option value="">No branches available</option>}
            {overview.branches.map((item) => {
              const restaurant = overview.restaurants.find(
                (entry) => entry.id === item.restaurant_id,
              );
              return (
                <option key={item.id} value={item.id}>
                  {restaurant ? `${restaurant.name} · ${item.name}` : item.name}
                </option>
              );
            })}
          </select>
        </label>
      </header>
      {branch ? (
        <HistoryResults key={branch} branch={branch} />
      ) : (
        <p className="history-loading">Choose a branch to view its order history.</p>
      )}
    </section>
  );
}
