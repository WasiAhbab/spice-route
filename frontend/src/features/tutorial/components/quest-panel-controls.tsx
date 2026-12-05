"use client";

import { questCopy } from "../locale";
import { setQuestPreferences, type QuestPreferences } from "../progress";

const sizes = { compact: "Compact", standard: "Standard", expanded: "Expanded" } as const;
const sides = { left: "Left", right: "Right" } as const;

export function QuestPanelControls({
  language,
  panelSize,
  panelSide,
}: Pick<QuestPreferences, "language" | "panelSize" | "panelSide">) {
  const { t } = questCopy(language);
  return (
    <div className="quest-panel-controls">
      <fieldset>
        <legend>{t("Panel size")}</legend>
        <div>
          {(Object.keys(sizes) as Array<keyof typeof sizes>).map((size) => (
            <button
              key={size}
              type="button"
              aria-pressed={size === panelSize}
              onClick={() => setQuestPreferences({ panelSize: size })}
            >
              {t(sizes[size])}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t("Panel position")}</legend>
        <div>
          {(Object.keys(sides) as Array<keyof typeof sides>).map((side) => (
            <button
              key={side}
              type="button"
              aria-pressed={side === panelSide}
              onClick={() => setQuestPreferences({ panelSide: side })}
            >
              {t(sides[side])}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
