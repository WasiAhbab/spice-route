import { useEffect, useRef, useState } from "react";
import { ChevronDown, Focus } from "lucide-react";
import type { Lesson } from "../lessons";
import { questCopy, type QuestLanguage } from "../locale";

type Props = {
  lesson: Lesson;
  language: QuestLanguage;
  done: boolean;
  skipped: boolean;
  issue?: string;
  tracking: boolean;
  onHighlight: (target: HTMLElement | null) => void;
  onFinish: () => void;
};

export function GuideLesson({
  lesson,
  language,
  done,
  skipped,
  issue,
  tracking,
  onHighlight,
  onFinish,
}: Props) {
  const [details, setDetails] = useState(false);
  const [searching, setSearching] = useState(false);
  const cancel = useRef<() => void>(() => {});
  useEffect(() => () => cancel.current(), []);

  function highlight() {
    const visibleControl = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>(`[data-tutorial~="${lesson.target}"]`),
      ).find((node) => node.getClientRects().length > 0 && !node.matches(":disabled"));

    const control = visibleControl();
    if (control) return onHighlight(control);

    // The guide can be ready before a newly opened section finishes loading.
    setSearching(true);
    function finish(target: HTMLElement | null) {
      cancel.current();
      setSearching(false);
      onHighlight(target);
    }

    const observer = new MutationObserver(() => {
      const target = visibleControl();
      if (target) finish(target);
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["disabled", "hidden", "data-tutorial"],
    });
    const timer = window.setTimeout(() => finish(null), 3500);
    cancel.current = () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }

  const { t, bn } = questCopy(language);
  const [instruction, ...steps] = lesson.steps;
  return (
    <section className="guide-lesson">
      <h3>{lesson.title}</h3>
      <p>{instruction}</p>
      {steps.length > 0 && (
        <button
          className="guide-tips"
          type="button"
          aria-expanded={details}
          onClick={() => setDetails(!details)}
        >
          <span aria-hidden="true">💡</span>
          {details
            ? bn
              ? "ধাপ লুকান"
              : "Hide steps"
            : bn
              ? "বাকি ধাপ দেখুন"
              : "Show remaining steps"}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
      {details && (
        <ol className="guide-steps" start={2}>
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {issue && (
        <p role="status" className="guide-issue">
          {issue}
        </p>
      )}
      {done && (
        <p className="guide-done" role="status">
          <span aria-hidden="true">✅</span>{" "}
          {t(lesson.verified ? "Action completed in Spice Route" : "Lesson read")}
        </p>
      )}
      {tracking && lesson.verified && !done && (
        <small>
          {bn ? "কাজ সফল হলে নিজে থেকেই টিক পড়বে।" : "Checked off automatically when you finish."}
        </small>
      )}
      <div className="guide-actions">
        {lesson.target && (
          <button
            type="button"
            className="tutorial-button"
            disabled={searching}
            onClick={highlight}
          >
            <Focus size={16} aria-hidden="true" />{" "}
            {searching ? (bn ? "খুঁজছি…" : "Finding the control…") : t("Show me where")}
          </button>
        )}
        {tracking && !done && (!skipped || !lesson.verified) && (
          <button
            type="button"
            className={lesson.verified ? "tutorial-text-button" : "tutorial-button"}
            onClick={onFinish}
          >
            <span aria-hidden="true">{lesson.verified ? "🕒" : "✅"}</span>
            {lesson.verified ? (bn ? "পরে করব" : "Do this later") : bn ? "পড়েছি" : "Mark as read"}
          </button>
        )}
        {tracking && skipped && !done && lesson.verified && (
          <small>{bn ? "পরে করার জন্য রাখা হয়েছে" : "Saved for later"}</small>
        )}
      </div>
    </section>
  );
}
