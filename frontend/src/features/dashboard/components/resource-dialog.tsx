"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, X, LoaderCircle } from "lucide-react";

export type DialogSpec = {
  title: string;
  description: string;
  fields?: ReactNode;
} & (
  | {
      submitLabel: string;
      destructive?: boolean;
      submit: (data: FormData) => Promise<void>;
      dismissLabel?: never;
    }
  | {
      dismissLabel: string;
      submit?: never;
      submitLabel?: never;
      destructive?: never;
    }
);

export function ResourceDialog({ spec, close }: { spec: DialogSpec; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => {
      if (element?.open) element.close();
    };
  }, []);

  function dismiss() {
    if (submitting.current) return;
    dialog.current?.close();
    close();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!spec.submit || submitting.current) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await spec.submit(data);
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to save. Try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="resource-dialog"
      aria-labelledby="resource-dialog-title"
      aria-describedby="resource-dialog-description"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <form onSubmit={save}>
        {spec.submit && (
          <div className="dialog-heading">
            {spec.destructive && (
              <span className="warning-symbol">
                <AlertTriangle size={21} />
              </span>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label="Close dialog"
              disabled={busy}
              onClick={dismiss}
            >
              <X size={20} />
            </button>
          </div>
        )}
        <h2
          id="resource-dialog-title"
          tabIndex={spec.submit ? undefined : -1}
          autoFocus={!spec.submit}
        >
          {spec.title}
        </h2>
        <p id="resource-dialog-description" className="muted">
          {spec.description}
        </p>
        {spec.fields && (
          <fieldset disabled={busy} className="dialog-fields">
            {spec.fields}
          </fieldset>
        )}
        {error && (
          <p className="dialog-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className={spec.submit ? "secondary" : undefined}
            disabled={busy}
            onClick={dismiss}
          >
            {spec.dismissLabel ?? "Cancel"}
          </button>
          {spec.submit && (
            <button
              type="submit"
              className={spec.destructive ? "danger-button" : undefined}
              disabled={busy}
            >
              {busy && <LoaderCircle className="spin" size={16} />}
              {busy ? "Saving…" : spec.submitLabel}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
