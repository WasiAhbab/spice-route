"use client";

import Link from "next/link";
import { ArrowUpRight, Compass, Play, Sparkles } from "lucide-react";
import { questCopy } from "../locale";
import { useTutorialProgress } from "../progress";
import { GuideEmblem, GuidePortrait } from "./guide-art";
import { QuestLanguageToggle } from "./quest-language-toggle";
import "../styles/tutorial.css";
import "../styles/quest.css";
import "../styles/quest-experience.css";

const speakers = {
  Cooky: "I’ll take you from the first ticket to the ready plate.",
  Gingy: "I’ll show you how the floor, team, and guests fit together.",
} as const;

export function TutorialInviteLink() {
  const { language } = useTutorialProgress();
  const { t } = questCopy(language);

  return (
    <a
      href="#spice-quest"
      className="quest-invite-jump"
      lang={language}
      data-quest-locale={language}
    >
      <Compass size={16} aria-hidden="true" /> {t("Explore Spice Quest")}
    </a>
  );
}

export function TutorialInvite() {
  const { language, mascots, introSeen } = useTutorialProgress();
  const { t } = questCopy(language);

  return (
    <section
      className="quest-invite-feature"
      id="spice-quest"
      lang={language}
      data-quest-locale={language}
      aria-labelledby="quest-invite-title"
    >
      <div className="quest-invite-copy">
        <div className="quest-invite-top">
          <p className="quest-invite-kicker">
            <Compass size={17} aria-hidden="true" /> {t("Your guides for the first shift")}
          </p>
          <QuestLanguageToggle language={language} />
        </div>
        <h2 id="quest-invite-title">{t("Learn the restaurant, one quest at a time.")}</h2>
        <p>
          {t(
            "Set your first table, send an order to the kitchen, and see service through to the guest’s review.",
          )}
        </p>
        <div className="quest-invite-guides">
          {(["Cooky", "Gingy"] as const).map((speaker) => (
            <div key={speaker}>
              {mascots && <GuidePortrait speaker={speaker} />}
              <p>
                <strong>{t(speaker)}</strong>
                {t(speakers[speaker])}
              </p>
            </div>
          ))}
        </div>
        <div className="quest-invite-actions">
          <Link className="quest-invite-play" href={introSeen ? "/tutorial#practice" : "/tutorial"}>
            <Play size={18} aria-hidden="true" />{" "}
            {t(introSeen ? "Continue my quest" : "Play Spice Quest")}{" "}
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
          <small>{t("Try a practice shift with sample data")}</small>
        </div>
      </div>
      {mascots && (
        <div className="quest-invite-art" aria-hidden="true">
          <i />
          <i />
          <Sparkles className="quest-invite-spark" size={38} />
          <GuideEmblem size={380} className="quest-invite-emblem" />
        </div>
      )}
    </section>
  );
}
