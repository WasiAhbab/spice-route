"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, LoaderCircle, MapPin, Plus, QrCode } from "lucide-react";
import Link from "next/link";
import { ApiError } from "@/lib/api";
import type { TableRow } from "../types";
import "../styles/table-setup.css";

type Capacity = { used: number; limit: number };

type Props = {
  branchName?: string;
  restaurantName?: string;
  tables: TableRow[];
  capacity?: Capacity;
  busy: boolean;
  create: (label: string) => Promise<TableRow>;
  openQr: (table: TableRow) => void;
  refresh: () => void;
};

function nextTableLabel(tables: TableRow[], created?: TableRow) {
  const used = new Set(tables.map(({ label }) => label.trim().toUpperCase()));
  if (created?.label) used.add(created.label.toUpperCase());
  for (let number = 1; ; number += 1) {
    const label = `T-${String(number).padStart(2, "0")}`;
    if (!used.has(label)) return label;
  }
}

export function TableSetup({
  branchName,
  restaurantName,
  tables,
  capacity,
  busy,
  create,
  openQr,
  refresh,
}: Props) {
  const fieldId = useId();
  const headingId = useId();
  const input = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const [created, setCreated] = useState<TableRow>();
  const suggested = nextTableLabel(tables, created);
  const location = [restaurantName, branchName].filter(Boolean).join(" · ");
  const full = !!capacity && capacity.used >= capacity.limit;
  const unavailable = !branchName || busy || full;
  const currentTable = created && (tables.find((table) => table.id === created.id) ?? created);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable || saving.current) return;
    const name = label.trim();
    if (!name) {
      setError("Enter a table label.");
      input.current?.focus();
      return;
    }
    saving.current = true;
    setPending(true);
    setError("");
    setCreated(undefined);
    try {
      setCreated(await create(name));
      setLabel("");
    } catch (failure) {
      if (failure instanceof ApiError && failure.status < 500) {
        setError(failure.message);
      } else {
        refresh();
        setError("Couldn’t confirm the new table. Check the directory before trying again.");
      }
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <section className="table-setup" aria-labelledby={headingId}>
      <div className="table-setup-content">
        <p className="table-setup-location">
          <MapPin size={16} aria-hidden="true" />
          <span>{location || "No branch selected"}</span>
        </p>
        <h2 id={headingId}>Add a table</h2>
        <p className="table-setup-description">Create a menu QR code for a table at this branch.</p>

        <form
          className="table-setup-form"
          data-tutorial="table"
          aria-busy={pending}
          onSubmit={(event) => void submit(event)}
        >
          <label htmlFor={fieldId}>Table label</label>
          <div className="table-setup-controls">
            <input
              id={fieldId}
              ref={input}
              name="name"
              placeholder={`e.g. ${suggested} or Window 3`}
              value={label}
              onChange={(event) => {
                setLabel(event.target.value);
                setError("");
              }}
              aria-describedby={`${fieldId}-hint${error ? ` ${fieldId}-error` : ""}`}
              autoComplete="off"
              maxLength={120}
              required
              disabled={unavailable}
              readOnly={pending}
            />
            <button type="submit" disabled={unavailable || pending}>
              {pending ? (
                <LoaderCircle className="spin" size={18} aria-hidden="true" />
              ) : (
                <Plus size={18} aria-hidden="true" />
              )}
              {pending ? "Adding…" : "Add table"}
            </button>
          </div>
          <div className="table-setup-help">
            <p id={`${fieldId}-hint`}>
              {!branchName
                ? "Choose a branch to add a table."
                : "Use a label guests can find on the floor."}
            </p>
            {!unavailable && label !== suggested && (
              <button
                type="button"
                className="table-label-suggestion"
                disabled={pending}
                onClick={() => {
                  setLabel(suggested);
                  setError("");
                  input.current?.focus();
                }}
              >
                Use {suggested}
              </button>
            )}
          </div>
          {error && (
            <p id={`${fieldId}-error`} className="table-setup-error" role="alert">
              {error}
            </p>
          )}
        </form>

        {full && (
          <p className="table-setup-limit">
            Your workspace has reached its table limit.{" "}
            <Link href="/dashboard/billing">View plan</Link>
          </p>
        )}
        {currentTable && (
          <div className="table-setup-success" data-motion="enter">
            <Check size={17} aria-hidden="true" />
            <p role="status">
              <strong>{currentTable.label}</strong> added.
            </p>
            {currentTable.active && (
              <button type="button" onClick={() => openQr(currentTable)}>
                View QR <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="table-setup-preview">
        <div className="table-sign" aria-hidden="true">
          <div className="table-sign-face">
            <span>Menu sign</span>
            <strong>{label.trim() || currentTable?.label || suggested}</strong>
            <QrCode size={21} aria-hidden="true" />
          </div>
        </div>
        {capacity && (
          <div className="table-setup-capacity">
            <div>
              <span>Workspace tables</span>
              <strong>
                {capacity.used} / {capacity.limit}
              </strong>
            </div>
            {capacity.limit > 0 && (
              <progress
                aria-label="Workspace table capacity"
                max={capacity.limit}
                value={Math.min(capacity.limit, capacity.used)}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
