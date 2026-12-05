"use client";

import { Languages } from "lucide-react";
import { questCopy, type QuestLanguage } from "../locale";
import { setQuestPreferences } from "../progress";

export function QuestLanguageToggle({ language }: { language: QuestLanguage }) {
  const { t } = questCopy(language);
  return (
    <div className="quest-language-toggle" role="group" aria-label={t("Quest language")}>
      <Languages size={15} aria-hidden="true" />
      <button
        type="button"
        lang="en"
        aria-label="English"
        aria-pressed={language === "en"}
        onClick={() => setQuestPreferences({ language: "en" })}
      >
        EN
      </button>
      <button
        type="button"
        lang="bn"
        aria-label="বাংলা"
        aria-pressed={language === "bn"}
        onClick={() => setQuestPreferences({ language: "bn" })}
      >
        বাংলা
      </button>
    </div>
  );
}
