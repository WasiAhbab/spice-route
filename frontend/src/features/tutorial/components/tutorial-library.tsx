"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Search } from "lucide-react";
import {
  banglaSearchTerms,
  glossary,
  guideLibrary,
  helpTopics,
  matchBanglaCopy,
  normalizeHelpQuestion,
} from "../help-topics";
import { matchLessons, type GuideRole, type Lesson } from "../lessons";
import { localizeLesson } from "../locale/content";
import { questCopy } from "../locale";
import { answersBn, glossaryBn } from "../locale/reference-bn";
import { GuidePortrait } from "./guide-art";
import { useTutorialProgress } from "../progress";

export function TutorialLibrary({
  candidates,
  compact = false,
  role,
}: {
  candidates?: readonly Lesson[];
  compact?: boolean;
  role?: GuideRole;
}) {
  const progress = useTutorialProgress();
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const language = progress.language;
  const { t, bn, number } = questCopy(language);
  const normalized = normalizeHelpQuestion(query);
  const banglaTerms = banglaSearchTerms(query);
  const eligible = candidates ?? guideLibrary(role);
  const matched = matchLessons(normalized, eligible);
  const localizedMatches = banglaTerms.length
    ? eligible.filter((item) => {
        const lesson = localizeLesson(item, "bn");
        return matchBanglaCopy(banglaTerms, [
          lesson.title,
          lesson.screen,
          ...lesson.steps,
          lesson.line,
        ]);
      })
    : [];
  const results = [...new Set([...matched, ...localizedMatches])].map((item) =>
    localizeLesson(item, language),
  );
  const terms = normalized.match(/[a-z0-9]+/g) ?? [];
  const exactTopics = helpTopics
    .filter((item) => {
      if (role && !item.roles.some((allowed) => allowed === role)) return false;
      if (!query.trim()) return true;
      return (
        terms.filter((term) => item.keywords.split(" ").includes(term)).length >=
          Math.max(1, Math.min(2, terms.length)) ||
        matchBanglaCopy(banglaTerms, answersBn[item.title] ?? [])
      );
    })
    .map((item) => {
      const [title, text] = (bn && answersBn[item.title]) || [item.title, item.text];
      return { title, text };
    });
  return (
    <div className="tutorial-library" data-compact={compact}>
      <label className="tutorial-search">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          aria-label={t("Search tutorial lessons")}
          placeholder={t("Search FAQ and lessons")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <p className="tutorial-result-count" aria-live="polite">
        {bn
          ? `${number(results.length)}টি পাঠ · ${number(exactTopics.length)}টি সমস্যার সমাধান`
          : `${number(results.length)} ${results.length === 1 ? "lesson" : "lessons"} · ${number(exactTopics.length)} troubleshooting answers`}
      </p>
      {exactTopics.length > 0 && (
        <div className="quest-answers">
          {exactTopics.map((item) => (
            <details key={item.title}>
              <summary>{item.title}</summary>
              <p>{item.text}</p>
            </details>
          ))}
        </div>
      )}
      {!query.trim() && (
        <button
          className="tutorial-text-button"
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? bn
              ? "পাঠগুলো লুকান"
              : "Hide lessons"
            : bn
              ? "সব পাঠ দেখুন"
              : "Browse all lessons"}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
      {(showAll || !!query.trim()) && (
        <div className="tutorial-library-list">
          {results.map((lesson) => (
            <details key={lesson.id} id={compact ? undefined : `lesson-${lesson.id}`}>
              <summary>
                <span>
                  <small>{lesson.screen}</small>
                  <strong>{lesson.title}</strong>
                </span>
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <div className="tutorial-library-detail">
                <div className="tutorial-guide-line">
                  {progress.mascots && <GuidePortrait speaker={lesson.speaker} />}
                  <p>
                    <strong>{t(lesson.speaker)}</strong>
                    {lesson.line}
                  </p>
                </div>
                <ol>
                  {lesson.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                {!lesson.page.includes("*") &&
                  !["/confirm-email", "/reset-password"].includes(lesson.page) && (
                    <Link className="tutorial-text-link" href={lesson.page}>
                      {bn ? `${lesson.screen} খুলুন` : `Open ${lesson.screen}`}{" "}
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  )}
              </div>
            </details>
          ))}
          {!results.length && !exactTopics.length && (
            <p>{t("No lessons match. Try “table QR”, “ওয়েটার”, or “backup”.")}</p>
          )}
        </div>
      )}
      {!query.trim() && (
        <div className="quest-reference-links">
          <details>
            <summary>{t("Glossary")}</summary>
            <dl>
              {glossary.map(({ term, meaning }) => {
                const [label, description] = (bn && glossaryBn[term]) || [term, meaning];
                return (
                  <div key={term}>
                    <dt>{label}</dt>
                    <dd>{description}</dd>
                  </div>
                );
              })}
            </dl>
          </details>
        </div>
      )}
    </div>
  );
}
