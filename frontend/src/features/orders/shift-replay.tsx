"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Film, Pause, Play } from "lucide-react";
import { ScopeSelector } from "@/features/dashboard/components/scope-selector";
import { useDateRange } from "@/features/dashboard/hooks/date-range";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { statusLabel, tableName } from "./order-model";
import "./styles/service-insights.css";

const milestoneLabels = {
  created_at: "NEW",
  accepted_at: "ACCEPTED",
  preparing_at: "PREPARING",
  ready_at: "READY",
  served_at: "SERVED",
  cancelled_at: "CANCELLED",
} as const;

type Milestone = keyof typeof milestoneLabels;
type Ticket = {
  id: string;
  order_token: string;
  status: string;
  source: string;
  table_label: string | null;
  created_at: string;
} & Partial<Record<Exclude<Milestone, "created_at">, string | null>>;
type Replay = { start: string; end: string; tickets: Ticket[] };
const stages = Object.keys(milestoneLabels) as Milestone[];
const time = new Intl.DateTimeFormat("en-BD", {
  timeZone: "Asia/Dhaka",
  hour: "numeric",
  minute: "2-digit",
});

function elapsed(start?: string | null, end?: string | null) {
  if (!start || !end) return "—";
  const minutes = Math.round((Date.parse(end) - Date.parse(start)) / 60_000);
  if (minutes < 0) return "—";
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

function ReplayTimeline({ replay }: { replay: Replay }) {
  const start = Date.parse(replay.start);
  const end = Date.parse(replay.end);
  const events = useMemo(
    () =>
      replay.tickets
        .flatMap((ticket) =>
          stages.flatMap((milestone) => {
            const timestamp = ticket[milestone];
            if (!timestamp) return [];
            const at = Date.parse(timestamp);
            return at >= start && at < end ? [{ ticket, milestone, at }] : [];
          }),
        )
        .sort((a, b) => a.at - b.at),
    [replay, start, end],
  );
  const [position, setPosition] = useState<number>();
  const [play, setPlay] = useState(false);
  const [selected, setSelected] = useState("");
  const ticketHeading = useRef<HTMLHeadingElement>(null);
  const [older, setOlder] = useState(1);
  const limit = events.length;
  const cursor = Math.min(position ?? limit, limit);
  const cursorTime = events[cursor - 1]?.at ?? start;

  useEffect(() => {
    if (!play || cursor >= limit) return;
    const timer = window.setTimeout(() => setPosition(cursor + 1), 750);
    return () => clearTimeout(timer);
  }, [cursor, limit, play]);

  if (!limit)
    return (
      <p className="panel service-insights-empty">No tickets were opened during this shift.</p>
    );

  const states = new Map<string, (typeof milestoneLabels)[Milestone]>();
  for (const event of events.slice(0, cursor)) {
    states.set(event.ticket.id, milestoneLabels[event.milestone]);
  }
  const current = [...states.values()];
  const totals = [
    ["Awaiting acceptance", "NEW"],
    ["Accepted", "ACCEPTED"],
    ["Preparing", "PREPARING"],
    ["Ready to deliver", "READY"],
    ["Served", "SERVED"],
    ["Canceled", "CANCELLED"],
  ];
  const list = events.slice(Math.max(0, cursor - older * 18), cursor).reverse();
  const focused =
    replay.tickets.find((ticket) => ticket.id === selected) ?? events[cursor - 1]?.ticket;

  return (
    <>
      <section className="panel replay-controls" aria-label="Replay controls">
        <div className="service-insights-heading">
          <div>
            <h2>Shift timeline</h2>
            <p>Dhaka time · {replay.tickets.length} tickets opened</p>
          </div>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              if (play && cursor < limit) setPlay(false);
              else {
                if (cursor === limit) setPosition(0);
                setPlay(true);
              }
            }}
          >
            {play && cursor < limit ? (
              <Pause size={17} aria-hidden="true" />
            ) : (
              <Play size={17} aria-hidden="true" />
            )}
            {play && cursor < limit ? "Pause replay" : "Play shift"}
          </button>
        </div>
        <label>
          At {time.format(cursorTime)} · {cursor} of {limit} events
          <input
            type="range"
            min={0}
            max={limit}
            value={cursor}
            aria-valuetext={`${time.format(cursorTime)}, event ${cursor} of ${limit}`}
            onChange={(event) => {
              setPlay(false);
              setPosition(Number(event.target.value));
            }}
          />
        </label>
        <dl className="service-insights-stats">
          {totals.map(([title, status]) => (
            <div key={status}>
              <dt>{title}</dt>
              <dd>{current.filter((item) => item === status).length}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="service-insights-grid">
        <section className="panel replay-events">
          <h2>Event log</h2>
          {list.length ? (
            <ol>
              {list.map(({ ticket, milestone, at }) => (
                <li key={`${ticket.id}-${milestone}`}>
                  <button
                    type="button"
                    className="secondary"
                    aria-pressed={focused?.id === ticket.id}
                    onClick={() => {
                      setSelected(ticket.id);
                      requestAnimationFrame(() => ticketHeading.current?.focus());
                    }}
                  >
                    <time dateTime={new Date(at).toISOString()}>{time.format(at)}</time>
                    <span>
                      <strong>{ticket.order_token}</strong>
                      <small>
                        {ticket.table_label ? tableName(ticket.table_label) : "Counter"}
                      </small>
                    </span>
                    <span className="service-insights-badge">
                      {statusLabel(milestoneLabels[milestone])}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">Move the timeline forward to see the first ticket.</p>
          )}
          {cursor > older * 18 && (
            <button type="button" className="secondary" onClick={() => setOlder(older + 1)}>
              Show earlier events
            </button>
          )}
        </section>
        <section className="panel replay-ticket" aria-labelledby="replay-ticket-title">
          <h2 id="replay-ticket-title" ref={ticketHeading} tabIndex={-1}>
            {focused ? `Ticket ${focused.order_token}` : "Ticket timing"}
          </h2>
          {focused ? (
            <>
              <p>
                {focused.table_label ? tableName(focused.table_label) : "Counter"} ·{" "}
                {focused.source === "QR" ? "Guest order" : "Staff order"}
              </p>
              <dl>
                <div>
                  <dt>Wait for acceptance</dt>
                  <dd>{elapsed(focused.created_at, focused.accepted_at)}</dd>
                </div>
                <div>
                  <dt>Kitchen preparation</dt>
                  <dd>{elapsed(focused.preparing_at, focused.ready_at)}</dd>
                </div>
                <div>
                  <dt>Ready to served</dt>
                  <dd>{elapsed(focused.ready_at, focused.served_at)}</dd>
                </div>
              </dl>
              <small>Timing uses the ticket’s recorded milestones.</small>
            </>
          ) : (
            <p className="muted">Select an event to see where the order spent its time.</p>
          )}
        </section>
      </div>
    </>
  );
}

export function ShiftReplay() {
  const { branch } = useWorkspace();
  const { to: date, setTo: setDate } = useDateRange();
  const query = useWorkspaceQuery<Replay>(
    branch && date ? `/analytics/branches/${branch}/shift-replay?date=${date}` : null,
  );

  return (
    <div className="service-insights">
      <section className="panel service-insights-filter" aria-labelledby="replay-filters">
        <h2 id="replay-filters">
          <Film size={20} aria-hidden="true" /> Choose a shift
        </h2>
        <div>
          <ScopeSelector />
          <label>
            Shift date
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
        </div>
      </section>
      {query.error ? (
        <p className="panel error" role="alert">
          {query.error}{" "}
          <button type="button" onClick={query.retry}>
            Retry
          </button>
        </p>
      ) : query.loading ? (
        <p className="panel" role="status">
          <Clock3 size={16} aria-hidden="true" /> Loading shift…
        </p>
      ) : query.data ? (
        <ReplayTimeline key={branch + date} replay={query.data} />
      ) : (
        <p className="panel service-insights-empty">
          Choose a branch and shift date to see its timeline.
        </p>
      )}
    </div>
  );
}
