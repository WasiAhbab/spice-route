"use client";

import { useState } from "react";
import { ArrowRight, BookOpen, Compass } from "lucide-react";
import { localizeTrack } from "../locale/content";
import { questCopy } from "../locale";
import { tracks } from "../quest-map";
import { setQuestPreferences, type QuestPreferences } from "../progress";
import type { GuideRole } from "../lessons";

export function QuestIntro({
  progress,
  onStart,
}: {
  progress: QuestPreferences;
  onStart: () => void;
}) {
  const [name, setName] = useState(progress.nickname);
  const [role, setRole] = useState<GuideRole>(progress.track);
  const { t, bn: bangla } = questCopy(progress.language);

  function choose(destination: "practice" | "library" | "skip") {
    setQuestPreferences({ nickname: name.trim(), track: role, introSeen: true });
    if (destination === "practice") onStart();
    if (destination === "library") document.getElementById("lessons")?.scrollIntoView();
  }

  return (
    <section className="quest-intro wrap" id="meet-the-guides" aria-labelledby="meet-title">
      <div>
        <p className="tutorial-eyebrow">
          <Compass size={17} aria-hidden="true" /> {t("Meet the guides")}
        </p>
        <h2 id="meet-title">{bangla ? "কী শিখতে চান?" : "What would you like to practice?"}</h2>
        <p>
          {bangla
            ? "যেকোনো বিভাগ থেকে শুরু করুন। আপনার রেস্তোরাঁর তথ্য বদলাবে না।"
            : "Start with any section. Your practice stays separate from your restaurant data."}
        </p>
      </div>
      <div className="quest-intro-form">
        <label>
          {t("What should we call you?")} <span>{t("(optional)")}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={32}
            autoComplete="off"
            placeholder={t("Your first name")}
          />
        </label>
        <label>
          {t("Your role")}
          <select value={role} onChange={(event) => setRole(event.target.value as GuideRole)}>
            {Object.keys(tracks).map((id) => (
              <option key={id} value={id}>
                {localizeTrack(id as GuideRole, progress.language).label}
              </option>
            ))}
          </select>
        </label>
        <p>{localizeTrack(role, progress.language).description}</p>
        <div className="tutorial-actions">
          <button className="tutorial-button" type="button" onClick={() => choose("practice")}>
            {t("Start practice")} <ArrowRight size={17} aria-hidden="true" />
          </button>
          <button
            className="tutorial-button tutorial-quiet"
            type="button"
            onClick={() => choose("library")}
          >
            <BookOpen size={16} aria-hidden="true" /> {t("FAQ")}
          </button>
          <button className="tutorial-text-button" type="button" onClick={() => choose("skip")}>
            {t("Skip for now")}
          </button>
        </div>
      </div>
    </section>
  );
}
