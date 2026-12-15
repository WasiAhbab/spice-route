"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { questCopy } from "@/features/tutorial/locale";
import { useTutorialProgress } from "@/features/tutorial/progress";
import { AlertTriangle, X, LoaderCircle } from "lucide-react";

export type DialogSpec = {
  title: string;
  description: string;
  fields?: ReactNode;
  className?: string;
} & (
  | {
      submitLabel: string;
      submitDisabled?: boolean;
      destructive?: boolean;
      submit: (data: FormData) => Promise<void>;
      dismissLabel?: never;
    }
  | {
      dismissLabel: string;
      submit?: never;
      submitLabel?: never;
      submitDisabled?: never;
      destructive?: never;
    }
);

export function ResourceDialog({
  spec,
  close,
  className = "",
  media,
}: {
  spec: DialogSpec;
  close: () => void;
  className?: string;
  media?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [guideTip, setGuideTip] = useState("");
  const guide = useTutorialProgress();
  const { t, bn } = questCopy(guide.language);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => {
      if (element?.open) element.close();
    };
  }, []);

  useEffect(() => {
    if (error) errorMessage.current?.focus();
  }, [error]);

  function dismiss() {
    if (submitting.current) return;
    dialog.current?.close();
    close();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!spec.submit || spec.submitDisabled || submitting.current) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setBusy(true);
    setError("");
    setGuideTip("");
    try {
      await spec.submit(data);
      dialog.current?.close();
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
      className={`resource-dialog ${spec.className ?? ""} ${className}`}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      {media}
      <form
        onSubmit={save}
        onInput={() => {
          if (guideTip) setGuideTip("");
        }}
        onInvalid={(event) => {
          if (!guide.enabled) return;
          const field = event.target;
          if (!(
            field instanceof HTMLInputElement ||
            field instanceof HTMLSelectElement ||
            field instanceof HTMLTextAreaElement
          ))
            return;
          setGuideTip(
            field.validity.valueMissing
              ? t("Fill in the highlighted field, then try saving again.")
              : bn
                ? t("Check the highlighted field, then try saving again.")
                : field.validationMessage,
          );
        }}
      >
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
        <h2 id={titleId} tabIndex={spec.submit ? undefined : -1} autoFocus={!spec.submit}>
          {spec.title}
        </h2>
        <p id={descriptionId} className="muted">
          {spec.description}
        </p>
        {spec.fields && (
          <fieldset disabled={busy} className="dialog-fields">
            {spec.fields}
          </fieldset>
        )}
        {guideTip && (
          <p
            className="quest-dialog-tip"
            lang={guide.language}
            data-quest-locale={guide.language}
            role="status"
          >
            <span aria-hidden="true">💡</span> {guideTip}
          </p>
        )}
        {error && (
          <p className="dialog-error" role="alert" ref={errorMessage} tabIndex={-1}>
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
              disabled={busy || spec.submitDisabled}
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
