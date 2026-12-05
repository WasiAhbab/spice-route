"use client";

import { questCopy } from "../locale";
import { Compass } from "lucide-react";
import { dismissQuestInvite, setGuideEnabled, useTutorialProgress } from "../progress";

export function QuestInvitation({ accountId }: { accountId?: string }) {
  const progress = useTutorialProgress();
  const { t } = questCopy(progress.language);
  if (!accountId || progress.enabled || progress.invited.includes(accountId)) return null;
  return (
    <section
      className="quest-invitation"
      lang={progress.language}
      data-quest-locale={progress.language}
      aria-label={t("Spice Quest invitation")}
    >
      <div>
        <strong>
          <Compass size={17} aria-hidden="true" /> {t("New to this workspace?")}
        </strong>
        <p>{t("Cooky and Gingy can guide you through the first tasks.")}</p>
      </div>
      <div className="tutorial-actions">
        <button
          type="button"
          className="tutorial-button"
          onClick={() => {
            dismissQuestInvite(accountId);
            setGuideEnabled(true);
          }}
        >
          {t("Start Real Setup")}
        </button>
        <button
          type="button"
          className="tutorial-text-button"
          onClick={() => dismissQuestInvite(accountId)}
        >
          {t("Not now")}
        </button>
      </div>
    </section>
  );
}
