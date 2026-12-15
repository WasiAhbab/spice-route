import { useRef } from "react";
import { BookOpen, Maximize2, Minus, Settings2, X } from "lucide-react";
import { questCopy, type QuestLanguage } from "../locale";
import { GuidePortrait } from "./guide-art";

type Props = {
  language: QuestLanguage;
  mascots: boolean;
  minimized: boolean;
  done: boolean;
  settings: boolean;
  onSettings: () => void;
  setMinimized: (minimized: boolean) => void;
  close: () => void;
};

export function GuideHeader({
  language,
  mascots,
  minimized,
  done,
  settings,
  onSettings,
  setMinimized,
  close,
}: Props) {
  const { t, bn } = questCopy(language);
  const minimize = useRef<HTMLButtonElement>(null);
  const expand = useRef<HTMLButtonElement>(null);

  return (
    <header className="tutorial-coach-head">
      <div className="quest-coach-title">
        {mascots ? <GuidePortrait speaker="Cooky" /> : <BookOpen size={19} aria-hidden="true" />}
        <h2>
          {minimized && done ? (bn ? "✅ কাজ সম্পন্ন" : "✅ Task complete") : t("Restaurant guide")}
        </h2>
      </div>
      <div className="quest-coach-tools">
        {minimized ? (
          <button
            ref={expand}
            className="tutorial-icon-button"
            type="button"
            aria-label={t("Expand guide")}
            onClick={() => {
              setMinimized(false);
              requestAnimationFrame(() => minimize.current?.focus({ preventScroll: true }));
            }}
          >
            <Maximize2 size={18} aria-hidden="true" />
          </button>
        ) : (
          <>
            <button
              className="tutorial-icon-button"
              type="button"
              aria-label={t("Guide settings")}
              title={t("Guide settings")}
              aria-pressed={settings}
              onClick={onSettings}
            >
              <Settings2 size={18} aria-hidden="true" />
            </button>
            <button
              ref={minimize}
              className="tutorial-icon-button"
              type="button"
              aria-label={t("Minimize guide")}
              title={bn ? "পরের পাতায় আবার খুলবে" : "Reopen in the next section"}
              onClick={() => {
                setMinimized(true);
                requestAnimationFrame(() => expand.current?.focus({ preventScroll: true }));
              }}
            >
              <Minus size={20} aria-hidden="true" />
            </button>
          </>
        )}
        <button
          className="tutorial-icon-button"
          type="button"
          aria-label={t("Close help")}
          title={bn ? "সাহায্য না চাপা পর্যন্ত বন্ধ রাখুন" : "Keep closed until I select Help"}
          onClick={close}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
