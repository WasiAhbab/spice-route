"use client";

import { useState } from "react";
import { ChartNoAxesColumn, Star } from "lucide-react";
import { DateRange } from "@/features/dashboard/components/date-range";
import { ScopeSelector } from "@/features/dashboard/components/scope-selector";
import { useDateRange } from "@/features/dashboard/hooks/date-range";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { CategoryArt, groupMenuItems } from "./components/menu-categories";
import "./styles/service-insights.css";

type Dish = { id: string; name: string; category: string; active: boolean };
type DishReport = {
  dish: Dish;
  stats: { portions: number; orders: number; prep_minutes: number | null; timed_orders: number };
  dayparts: { period: number; portions: number; prep_minutes: number | null }[];
  pairings: { id: string; name: string; orders: number }[];
  reviewStats: { count: number; average: number | null };
  reviews: { rating: number; comment: string | null; created_at: string }[];
};

const mealPeriods = [
  "Morning · before 11 am",
  "Lunch · 11 am–3 pm",
  "Afternoon · 3–6 pm",
  "Dinner · after 6 pm",
];

const reviewDate = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function DishPerformance() {
  const { branch } = useWorkspace();
  const dates = useDateRange();
  const { from, to } = dates;
  const [selected, setSelected] = useState<{ branch: string; dish: string }>();
  const valid = !!(from && to && from <= to && Date.parse(to) - Date.parse(from) <= 90 * 86400000);
  const path =
    branch && valid ? `/analytics/branches/${branch}/dish-performance?from=${from}&to=${to}` : null;
  const dishes = useWorkspaceQuery<Dish[]>(path);
  const item =
    selected?.branch === branch && dishes.data?.some((dish) => dish.id === selected.dish)
      ? selected.dish
      : (Array.from(groupMenuItems(dishes.data ?? []).values())
          .flat()
          .find((dish) => dish.active)?.id ?? dishes.data?.[0]?.id);
  const report = useWorkspaceQuery<DishReport>(path && item ? `${path}&item=${item}` : null);
  const data = report.data;

  return (
    <div className="service-insights">
      <section className="panel service-insights-filter" aria-labelledby="dish-filters">
        <h2 id="dish-filters">
          <ChartNoAxesColumn size={20} aria-hidden="true" /> Choose a dish and date range
        </h2>
        <div>
          <ScopeSelector />
          <DateRange {...dates} />
          <label>
            Dish
            <select
              value={item ?? ""}
              disabled={!dishes.data?.length}
              onChange={(event) => setSelected({ branch, dish: event.target.value })}
            >
              {!item && <option value="">No dishes to show</option>}
              {Array.from(groupMenuItems(dishes.data ?? []), ([category, items]) => (
                <optgroup key={category} label={category}>
                  {items.map((dish) => (
                    <option key={dish.id} value={dish.id}>
                      {dish.name}
                      {dish.active ? "" : " (archived)"}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
      </section>
      {dishes.error || report.error ? (
        <p role="alert" className="panel error">
          {dishes.error || report.error}{" "}
          <button type="button" onClick={dishes.error ? dishes.retry : report.retry}>
            Retry
          </button>
        </p>
      ) : !valid ? (
        <p className="panel service-insights-empty">Choose a date range of up to 91 days.</p>
      ) : dishes.loading || report.loading ? (
        <p className="panel" role="status">
          Loading dish performance…
        </p>
      ) : data ? (
        <>
          <section className="panel dish-overview" aria-label="Dish metrics">
            <div className="dish-overview-title">
              <CategoryArt name={`${data.dish.name} ${data.dish.category}`} />
              <div>
                <small>{data.dish.category}</small>
                <h2>{data.dish.name}</h2>
              </div>
            </div>
            <dl className="service-insights-stats">
              <div>
                <dt>Portions served</dt>
                <dd>{data.stats.portions}</dd>
              </div>
              <div>
                <dt>Served tickets</dt>
                <dd>{data.stats.orders}</dd>
              </div>
              <div>
                <dt>Average ticket prep</dt>
                <dd>{data.stats.prep_minutes == null ? "—" : `${data.stats.prep_minutes} min`}</dd>
                <small>{data.stats.timed_orders} timed tickets</small>
              </div>
              <div>
                <dt>Dish rating</dt>
                <dd>
                  {data.reviewStats.average == null ? "—" : `${data.reviewStats.average} / 5`}
                </dd>
                <small>{data.reviewStats.count} dish reviews</small>
              </div>
            </dl>
            <p className="muted">
              Preparation timing covers the entire ticket containing this dish.
            </p>
          </section>
          <section className="panel dish-pairings">
            <h2>By time of day</h2>
            <p className="muted">Based on when the ticket was opened in Dhaka time.</p>
            {data.dayparts.length ? (
              <ul>
                {data.dayparts.map((period) => (
                  <li key={period.period}>
                    <strong>{mealPeriods[period.period - 1]}</strong>
                    <span>
                      {period.portions} served ·{" "}
                      {period.prep_minutes == null
                        ? "Prep time unavailable"
                        : `${period.prep_minutes} min average prep`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No served portions in this date range.</p>
            )}
          </section>
          <div className="service-insights-grid">
            <section className="panel dish-pairings">
              <h2>Ordered together</h2>
              {data.pairings.length ? (
                <ul>
                  {data.pairings.map((pair) => (
                    <li key={pair.id}>
                      <strong>{pair.name}</strong>
                      <span>
                        {pair.orders} {pair.orders === 1 ? "ticket" : "tickets"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No dishes were served with this item in this date range.</p>
              )}
            </section>
            <section className="panel dish-reviews">
              <h2>What guests said</h2>
              {data.reviews.length ? (
                <ul>
                  {data.reviews.map((review, index) => (
                    <li key={`${review.created_at}-${index}`}>
                      <div>
                        <strong>
                          <Star size={15} aria-hidden="true" /> {review.rating} / 5
                        </strong>
                        <time dateTime={review.created_at}>
                          {reviewDate.format(new Date(review.created_at))}
                        </time>
                      </div>
                      {review.comment && <p>{review.comment}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">
                  Reviews appear when a guest chooses this dish on their order feedback form.
                </p>
              )}
            </section>
          </div>
        </>
      ) : (
        <p className="panel service-insights-empty">
          Choose a branch with menu items to see performance.
        </p>
      )}
    </div>
  );
}
