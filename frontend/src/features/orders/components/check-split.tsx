"use client";

import { useRef, useState } from "react";
import { CircleCheck, GitFork, Minus, Plus, RefreshCw } from "lucide-react";
import { request } from "@/lib/api";
import { money, type TicketLine } from "../order-model";
import "../styles/check-split.css";

type SplitMode = "EVEN" | "ITEMS";
type Action = {
  action: "view" | "configure" | "join" | "claim" | "even" | "settle";
  mode?: SplitMode;
  guests?: number;
  item?: string;
  quantity?: number;
  seat?: number;
};
type Split = {
  mode: SplitMode | null;
  guests: number;
  mySeat: number;
  closed: boolean;
  unassigned: number;
  items: Array<TicketLine & { id: string; order: string; claimed: number; mine: number }>;
  shares: Array<{ seat: number; amount: number; settled: boolean }>;
};

type Props = { token: string; code: string; visitKey: string } | { branch: string; visit: string };

export function CheckSplit(props: Props) {
  const staff = "branch" in props;
  const [split, setSplit] = useState<Split>();
  const [mode, setMode] = useState<SplitMode>("EVEN");
  const [guests, setGuests] = useState(2);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const guestKey = useRef("");

  async function update(action: Action) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      let result: Split;
      if ("branch" in props) {
        const path = `/orders/branches/${props.branch}/checks/${props.visit}/split`;
        result =
          action.action === "view"
            ? await request<Split>(path)
            : await request<Split>(path, undefined, "POST", action);
      } else {
        if (!guestKey.current) {
          const storage = `spice-check-guest:${props.token}:${props.visitKey}`;
          try {
            guestKey.current = localStorage.getItem(storage) ?? crypto.randomUUID();
            localStorage.setItem(storage, guestKey.current);
          } catch {
            if (!guestKey.current) guestKey.current = crypto.randomUUID();
          }
        }
        result = await request<Split>(
          `/public/orders/table/${props.token}/split`,
          undefined,
          "POST",
          {
            ...action,
            code: props.code,
            guestKey: guestKey.current,
          },
        );
      }
      setSplit(result);
      if (action.action === "even") setChanging(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update the split.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="check-split service-no-print" aria-label="Split the check">
      <header>
        <div>
          <h3>
            <GitFork size={18} aria-hidden="true" /> Split the check
          </h3>
          <p>
            {staff
              ? "Review each guest’s share and record payment at the counter."
              : "Divide the table total or claim the dishes you ordered."}
          </p>
        </div>
        {split && (
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => void update({ action: "view" })}
          >
            <RefreshCw size={15} aria-hidden="true" /> Refresh split
          </button>
        )}
      </header>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!split ? (
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => void update({ action: "view" })}
        >
          {busy ? "Loading split…" : "Open split check"}
        </button>
      ) : (
        <>
          {(!split.mode || changing) && (
            <div className="check-split-options">
              {!staff && (
                <label>
                  How to split
                  <select
                    disabled={busy}
                    value={mode}
                    onChange={(event) => setMode(event.target.value as SplitMode)}
                  >
                    <option value="EVEN">Split evenly</option>
                    <option value="ITEMS">Claim dishes</option>
                  </select>
                </label>
              )}
              <label>
                Guests
                <select
                  value={guests}
                  disabled={busy}
                  onChange={(event) => setGuests(Number(event.target.value))}
                >
                  {Array.from({ length: 11 }, (_, index) => index + 2).map((count) => (
                    <option key={count}>{count}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void update({ action: staff ? "even" : "configure", mode, guests })}
              >
                {changing ? "Replace with even split" : staff ? "Set up even split" : "Start split"}
              </button>
              {changing && (
                <button type="button" className="secondary" onClick={() => setChanging(false)}>
                  Cancel
                </button>
              )}
            </div>
          )}
          {split.mode && (
            <>
              <p className="check-split-caption" role="status">
                {split.mode === "ITEMS" ? "Itemized split" : "Even split"} · {split.guests} guests
                {split.mySeat > 0 && ` · You’re Guest ${split.mySeat}`}
              </p>
              <ul className="check-split-shares">
                {split.shares.map((share) => (
                  <li key={share.seat} data-mine={split.mySeat === share.seat}>
                    <span>Guest {share.seat}</span>
                    <strong>{money(share.amount)}</strong>
                    {staff && share.settled && (
                      <small>
                        <CircleCheck size={14} aria-hidden="true" /> Recorded
                      </small>
                    )}
                    {staff &&
                      split.closed &&
                      split.unassigned === 0 &&
                      !share.settled &&
                      share.amount > 0 && (
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          aria-label={`Record settlement for Guest ${share.seat}`}
                          onClick={() => void update({ action: "settle", seat: share.seat })}
                        >
                          Record settlement
                        </button>
                      )}
                  </li>
                ))}
              </ul>
              {split.mode === "ITEMS" && (
                <>
                  <p>
                    Unassigned total <strong>{money(split.unassigned)}</strong>
                  </p>
                  {!staff && split.mySeat === 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void update({ action: "join" })}
                    >
                      Join to claim dishes
                    </button>
                  )}
                  {!staff && split.mySeat > 0 && (
                    <ul className="check-split-items">
                      {split.items.map((item) => (
                        <li key={item.id}>
                          <div>
                            <strong>{item.name}</strong>
                            <small>
                              {item.order} · {money(item.price)} each ·{" "}
                              {item.quantity - item.claimed} unclaimed
                            </small>
                            {!!item.modifiers?.length && (
                              <small>
                                {item.modifiers.map((option) => option.name).join(" · ")}
                              </small>
                            )}
                          </div>
                          <div className="check-split-line-actions">
                            <button
                              type="button"
                              className="secondary"
                              aria-label={`Release one ${item.name}`}
                              disabled={busy || item.mine === 0}
                              onClick={() =>
                                void update({
                                  action: "claim",
                                  item: item.id,
                                  quantity: item.mine - 1,
                                })
                              }
                            >
                              <Minus size={16} aria-hidden="true" />
                            </button>
                            <output aria-label={`Your portions of ${item.name}`}>
                              {item.mine}
                            </output>
                            <button
                              type="button"
                              className="secondary"
                              aria-label={`Claim one ${item.name}`}
                              disabled={busy || item.quantity === item.claimed}
                              onClick={() =>
                                void update({
                                  action: "claim",
                                  item: item.id,
                                  quantity: item.mine + 1,
                                })
                              }
                            >
                              <Plus size={16} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      ))}
                      {split.items.length === 0 && (
                        <li>Dishes will appear as orders are placed.</li>
                      )}
                    </ul>
                  )}
                </>
              )}
              {staff && !split.closed && <p>Close the check after service to record the shares.</p>}
              {staff && !changing && !split.shares.some((share) => share.settled) && (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setGuests(split.guests);
                    setChanging(true);
                  }}
                >
                  {split.mode === "ITEMS" ? "Switch to even split" : "Change guest count"}
                </button>
              )}
              {changing && split.mode === "ITEMS" && (
                <p role="status">Replacing the split clears the current dish claims.</p>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
