"use client";

import Link from "next/link";
import { ArrowRight, Check, Circle, Minus } from "lucide-react";
import type { GuideRole, Lesson } from "../lessons";
import { localizeLesson, localizeMission } from "../locale/content";
import { questCopy, type QuestLanguage } from "../locale";
import { questsFor } from "../quest-map";

const emailLinks = new Set(["/confirm-email", "/reset-password"]);

export function QuestChecklist({
  role,
  language,
  eligible,
  currentPage,
  completed,
  skipped,
  onChoose,
}: {
  role: GuideRole;
  language: QuestLanguage;
  eligible: readonly Lesson[];
  currentPage: string;
  completed: readonly string[];
  skipped: readonly string[];
  onChoose: (lesson: Lesson) => void;
}) {
  const { t, number } = questCopy(language);
  const steps = new Map(eligible.map((lesson) => [lesson.id, localizeLesson(lesson, language)]));
  return (
    <div className="quest-checklist" aria-label={t("Real Setup checklist")}>
      {questsFor(role).map((entry) => {
        const mission = localizeMission(entry, language);
        const entries = mission.lessons.flatMap((id) => {
          const lesson = steps.get(id);
          return lesson ? [lesson] : [];
        });
        if (!entries.length) return null;
        const finished = entries.filter(({ id }) => completed.includes(id)).length;
        return (
          <details
            key={mission.id}
            open={entries.some((entry) => entry.page === currentPage) || undefined}
          >
            <summary>
              <span>{mission.title}</span>
              <small>
                {number(finished)}/{number(entries.length)}
              </small>
            </summary>
            <ul>
              {entries.map((lesson) => {
                const done = completed.includes(lesson.id);
                const passed = skipped.includes(lesson.id);
                const Icon = done ? Check : passed ? Minus : Circle;
                return (
                  <li key={lesson.id}>
                    <Icon
                      size={15}
                      aria-label={t(done ? "Completed" : passed ? "Skipped" : "Available")}
                    />
                    {lesson.page === currentPage ? (
                      <button
                        type="button"
                        className="tutorial-text-button"
                        onClick={() => onChoose(lesson)}
                      >
                        {lesson.title}
                      </button>
                    ) : lesson.page.includes("*") || emailLinks.has(lesson.page) ? (
                      <span>
                        {lesson.title} <small>· {t("from its own link")}</small>
                      </span>
                    ) : (
                      <Link
                        href={lesson.page}
                        className="tutorial-text-link"
                        onClick={() => onChoose(lesson)}
                      >
                        {lesson.title} <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
