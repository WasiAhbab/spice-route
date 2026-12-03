"use client";

import {
  ChartNoAxesColumnIncreasing,
  MapPin,
  MessageSquare,
  Star,
  ThumbsUp,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { OverviewSummary } from "../types";

const shortDate = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function OverviewPanel({ summary, scope }: { summary: OverviewSummary; scope: string }) {
  const { metrics, ratings, days, locations } = summary;
  const stats = [
    {
      label: "Average rating",
      value: metrics.average?.toFixed(2) ?? "—",
      icon: Star,
      tone: "gold",
    },
    { label: "Total responses", value: metrics.responses, icon: MessageSquare, tone: "sage" },
    { label: "Positive ratings", value: metrics.positive, icon: ThumbsUp, tone: "sage" },
    { label: "Needs attention", value: metrics.attention, icon: TriangleAlert, tone: "clay" },
  ];

  return (
    <div className="overview-data">
      <div className="overview-result-heading">
        <h2>{scope}</h2>
        <p>
          {locations.length} {locations.length === 1 ? "branch" : "branches"} in this view
        </p>
      </div>
      <dl className="overview-metrics" aria-label="Feedback metrics">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <div className="panel overview-metric" key={label} data-tone={tone} data-motion="enter">
            <dt>
              <Icon size={16} aria-hidden="true" /> {label}
            </dt>
            <dd>
              {value}
              {label === "Average rating" && metrics.average !== null && <small> / 5</small>}
            </dd>
          </div>
        ))}
      </dl>

      {metrics.responses > 0 ? (
        <div className="charts overview-charts">
          <section className="panel">
            <h3>
              <ChartNoAxesColumnIncreasing size={19} aria-hidden="true" /> Rating distribution
            </h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={ratings} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="#e6ebe1" />
                <XAxis dataKey="rating" tickFormatter={(rating) => `${rating} ★`} />
                <YAxis allowDecimals={false} width={34} />
                <Tooltip labelFormatter={(rating) => `${rating} of 5 stars`} />
                <Bar
                  dataKey="count"
                  name="Responses"
                  fill="#547862"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </section>
          <section className="panel">
            <h3>
              <TrendingUp size={19} aria-hidden="true" /> Feedback over time
            </h3>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={days} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="#e6ebe1" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(date) => shortDate.format(new Date(date))}
                  minTickGap={28}
                />
                <YAxis allowDecimals={false} width={34} />
                <Tooltip labelFormatter={(date) => shortDate.format(new Date(date))} />
                <Line
                  type="monotone"
                  dataKey="count"
                  name="Responses"
                  stroke="#96654a"
                  strokeWidth={2.5}
                  dot={days.length === 1}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </section>
        </div>
      ) : (
        <div className="panel overview-state">
          <MessageSquare size={22} aria-hidden="true" />
          <div>
            <h3>No feedback in this view</h3>
            <p>Try a different location, rating, or date range.</p>
          </div>
        </div>
      )}

      {locations.length > 0 && (
        <section className="panel overview-branches">
          <h3>
            <MapPin size={18} aria-hidden="true" /> Branch performance
          </h3>
          <div className="overview-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Branch</th>
                  <th scope="col">Responses</th>
                  <th scope="col">Average</th>
                </tr>
              </thead>
              <tbody>
                {locations.map((location) => (
                  <tr key={location.id}>
                    <th scope="row">
                      {location.name}
                      <small>{location.restaurant}</small>
                    </th>
                    <td>{location.responses}</td>
                    <td>
                      {location.average === null ? "—" : `${location.average.toFixed(2)} / 5`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
