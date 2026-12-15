"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { questCopy, type QuestLanguage } from "../locale";
import { X } from "lucide-react";

export function QuestSpotlight({
  language,
  target,
  label,
  onDismiss,
  onEnd,
}: {
  language: QuestLanguage;
  target: HTMLElement;
  label: string;
  onDismiss: () => void;
  onEnd: () => void;
}) {
  const { t } = questCopy(language);
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number }>();

  useEffect(() => {
    let frame = 0;
    target.setAttribute("data-tutorial-highlight", "");
    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!target.isConnected) {
          onEnd();
          return;
        }
        const rect = target.getBoundingClientRect();
        const top = Math.max(0, rect.top - 5);
        const left = Math.max(0, rect.left - 5);
        setBox({
          top,
          left,
          width: Math.max(0, Math.min(innerWidth, rect.right + 5) - left),
          height: Math.max(0, Math.min(innerHeight, rect.bottom + 5) - top),
        });
      });
    }
    const observer = new ResizeObserver(update);
    observer.observe(target);
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") onEnd();
    }
    // Let the targeted control receive its normal click and validation behavior.
    target.addEventListener("click", onEnd);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("keydown", key);
    const expiry = window.setTimeout(onEnd, 15000);
    update();
    return () => {
      target.removeAttribute("data-tutorial-highlight");
      target.removeEventListener("click", onEnd);
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(expiry);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("keydown", key);
    };
  }, [onEnd, target]);

  if (!box?.width || !box.height) return null;
  const style: CSSProperties = {
    top: box.top,
    left: box.left,
    width: box.width,
    height: box.height,
  };
  return createPortal(
    <div
      className="quest-spotlight"
      lang={language}
      data-quest-locale={language}
      aria-label={t("Tutorial highlight")}
    >
      <div className="quest-cutout" style={style} aria-hidden="true" />
      <div
        className="quest-spotlight-note"
        data-edge={box.top + box.height > window.innerHeight - 108 ? "top" : "bottom"}
      >
        <span>{label}</span>
        <button type="button" aria-label={t("Dismiss highlight")} onClick={onDismiss}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
