"use client";

import { BookOpen, ArrowRight, X } from "lucide-react";
import type { GuideRole } from "../lessons";
import { questCopy } from "../locale";
import { setGuideState, useTutorialProgress } from "../progress";
import { QuestLanguageToggle } from "./quest-language-toggle";

export function QuestInvitation({ accountId, role }: { accountId?: string; role: GuideRole }) {
  const { language, guides, accountId: bound } = useTutorialProgress();
  const { t, bn } = questCopy(language);
  if (!accountId || bound !== accountId || guides[accountId]) return null;

  const skip = () => setGuideState(accountId, "skipped");
  return (
    <section className="guide-intro" aria-label={t("Restaurant guide")} lang={language}>
      <header>
        <strong>
          <BookOpen size={18} aria-hidden="true" /> {t("Restaurant guide")}
        </strong>
        <QuestLanguageToggle language={language} />
        <button type="button" className="guide-dismiss" aria-label={t("Close help")} onClick={skip}>
          <X size={19} aria-hidden="true" />
        </button>
      </header>
      <h2>{bn ? "কীভাবে কাজ করবেন দেখে নিন" : "Want a tour of your workspace?"}</h2>
      <p>
        {role === "OWNER"
          ? bn
            ? "প্রথম শাখা থেকে মেনু, টেবিল, কর্মী, অর্ডার, বিল ও রিপোর্ট ধাপে ধাপে শিখুন।"
            : "Set up your branch, menu and team. Then follow a table from its first order to the bill and guest feedback."
          : bn
            ? "নিজের ভূমিকার কাজগুলো একে একে শিখুন।"
            : "Follow the steps for your role, or jump straight to the task you need."}
      </p>
      <div className="guide-intro-actions">
        <button type="button" onClick={() => setGuideState(accountId, "open")}>
          {bn ? "গাইড শুরু করুন" : "Start tour"} <ArrowRight size={17} aria-hidden="true" />
        </button>
        <button className="secondary" type="button" onClick={skip}>
          {bn ? "এখন এড়িয়ে যান" : "Skip tour"}
        </button>
        <small>{bn ? "পরে সাহায্য থেকে খুলুন।" : "Reopen anytime from Help."}</small>
      </div>
    </section>
  );
}
