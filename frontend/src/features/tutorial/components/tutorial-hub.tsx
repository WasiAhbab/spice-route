"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  ChefHat,
  Compass,
  Flag,
  LockKeyhole,
  Pause,
  Play,
  Printer,
  Sparkles,
} from "lucide-react";
import { Brand } from "@/components/brand/brand";
import { localizeMission, localizeTask, localizeTrack } from "../locale/content";
import { questCopy } from "../locale";
import { QuestPlanGuide } from "./quest-plan-guide";
import { QuestLanguageToggle } from "./quest-language-toggle";
import { questsFor, tracks } from "../quest-map";
import type { GuideRole } from "../lessons";
import {
  clearPractice,
  completeTutorialStep,
  savePracticePosition,
  setGuideEnabled,
  setQuestPreferences,
  useTutorialProgress,
} from "../progress";
import { GuideEmblem } from "./guide-art";
import { GuideDialogue, questChime } from "./guide-dialogue";
import { DemoShift } from "./demo-shift";
import { PracticeExercise } from "./practice-exercise";
import { QuestIntro } from "./quest-intro";
import { QuestPreferencesPanel } from "./quest-preferences";
import { TutorialLibrary } from "./tutorial-library";
import "../styles/tutorial.css";
import "../styles/quest.css";
import "../styles/quest-experience.css";

const pointsPerTask = 20;
const levels = ["Kitchen Rookie", "Prep Cook", "Shift Lead", "Spice Master"] as const;
const spice = ["✧", "✦", "✶", "✷", "✹", "✦", "✧", "✶"];

export function TutorialHub() {
  const progress = useTutorialProgress();
  const [finished, setFinished] = useState(false);
  const [paused, setPaused] = useState(false);
  const [replaying, setReplaying] = useState("");
  const [hint, setHint] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const language = progress.language;
  const { t, bn, number } = questCopy(language);
  const track = localizeTrack(progress.track, language);
  const trail = questsFor(progress.track).map((entry) => localizeMission(entry, language));
  const allTasks = trail.flatMap((mission) => mission.steps);
  const earned = (id: string) => progress.practice.includes(id);
  const skipped = (id: string) => progress.practice.includes("skip:" + id) && !earned(id);
  const passed = (id: string) => earned(id) || skipped(id);
  const completed = allTasks.filter((task) => earned(task.id)).length;
  const badges = trail.filter((mission) => mission.steps.every((task) => earned(task.id)));
  const unlockedThrough = trail.findIndex((entry) => entry.steps.some((task) => !passed(task.id)));
  const furthest = unlockedThrough === -1 ? trail.length - 1 : unlockedThrough;
  const remembered = trail.findIndex((mission) => mission.id === progress.position?.mission);
  const missionIndex = remembered >= 0 ? Math.min(remembered, furthest) : furthest;
  const mission = trail[missionIndex];
  const firstIncomplete = mission.steps.findIndex((task) => !passed(task.id));
  const stepIndex =
    remembered === missionIndex
      ? Math.min(progress.position?.step ?? 0, mission.steps.length - 1)
      : Math.max(0, firstIncomplete);
  const step = localizeTask(mission.steps[stepIndex], language);
  const last = missionIndex === trail.length - 1 && stepIndex === mission.steps.length - 1;
  const done = passed(step.id) && replaying !== step.id;
  const level =
    levels[
      Math.min(levels.length - 1, Math.floor((completed / allTasks.length) * (levels.length - 1)))
    ];

  useEffect(() => {
    const previous = document.title;
    const title = bn
      ? "স্পাইস কোয়েস্ট | Spice Route শেখার অভিযান"
      : "Spice Quest | Spice Route tutorial";
    document.title = title;
    return () => {
      if (document.title === title) document.title = previous;
    };
  }, [bn]);

  function openStep(index: number, stepNumber: number) {
    savePracticePosition(trail[index].id, stepNumber);
    setFinished(false);
    setPaused(false);
    setReplaying("");
    setHint(false);
    heading.current?.focus();
  }

  function showPractice() {
    setPaused(false);
    document.getElementById("practice")?.scrollIntoView();
  }

  function next() {
    if (stepIndex + 1 < mission.steps.length) openStep(missionIndex, stepIndex + 1);
    else if (!last) openStep(missionIndex + 1, 0);
    else {
      setFinished(true);
      heading.current?.focus();
    }
  }

  return (
    <main className="tutorial-hub" lang={language} data-quest-locale={language}>
      <header className="tutorial-top wrap">
        <Brand />
        <div className="quest-top-actions">
          <QuestLanguageToggle language={language} />
          <Link className="tutorial-text-link" href="/">
            <ArrowLeft size={16} aria-hidden="true" /> {t("Back to Spice Route")}
          </Link>
        </div>
      </header>
      <section className="tutorial-cover wrap" aria-labelledby="tutorial-title">
        <div className="tutorial-cover-copy">
          <p className="tutorial-eyebrow">
            <Compass size={16} aria-hidden="true" /> {t("The Spice Route tutorial")}
          </p>
          <h1 id="tutorial-title">{t("Spice Quest")}</h1>
          <p>
            {t(
              "Meet Cooky and Gingy. Follow a spice trail built for your role, from your first task to the end of service.",
            )}
          </p>
          <div className="tutorial-actions">
            <a
              className="tutorial-button tutorial-gold"
              href={progress.introSeen ? "#practice" : "#meet-the-guides"}
              onClick={() => setPaused(false)}
            >
              <Play size={18} aria-hidden="true" />{" "}
              {t(completed ? "Continue my quest" : "Play the tutorial")}
            </a>
            <a className="tutorial-button tutorial-quiet" href="#demo-shift">
              {bn ? "ডেমো শিফট চালান" : "Run a demo shift"}
            </a>
            <a className="tutorial-button tutorial-quiet" href="#live-guide">
              {t("Real Setup")} <ArrowDown size={16} aria-hidden="true" />
            </a>
          </div>
          {progress.track === "OWNER" && (
            <a className="quest-cover-plans" href="#plan-guide">
              {t("Compare plan allowances")} <ArrowDown size={15} aria-hidden="true" />
            </a>
          )}
          <small>
            {t(
              "Practice Kitchen uses example records. Your tutorial progress is saved on this browser.",
            )}
          </small>
        </div>
        {progress.mascots && (
          <div className="tutorial-cover-art">
            <GuideEmblem
              className="tutorial-emblem"
              alt={t("Cooky the cooking pot and Gingy the ginger, with a bowl of curry")}
            />
          </div>
        )}
      </section>
      {!progress.introSeen && (
        <QuestIntro key={progress.track} progress={progress} onStart={showPractice} />
      )}

      <DemoShift bangla={bn} />

      <section className="tutorial-campaign wrap" id="practice" aria-labelledby="practice-title">
        <div className="tutorial-section-heading">
          <div>
            <p className="tutorial-eyebrow">
              <ChefHat size={17} aria-hidden="true" /> {t("Practice Kitchen")}
            </p>
            <h2 id="practice-title">
              {progress.nickname
                ? bn
                  ? `${progress.nickname} · মসলার অভিযান`
                  : `${progress.nickname}’s spice trail`
                : t("Your spice trail")}
            </h2>
          </div>
          <div className="quest-score">
            <span>
              <Sparkles size={16} aria-hidden="true" /> {number(completed * pointsPerTask)}{" "}
              {bn ? "অভিজ্ঞতা পয়েন্ট" : "XP"}
            </span>
            <strong>{t(level)}</strong>
            <div className="tutorial-meter">
              <label htmlFor="tutorial-practice-progress">
                {bn
                  ? `${number(allTasks.length)}টির মধ্যে ${number(completed)}টি কাজ সম্পন্ন`
                  : `${number(completed)} of ${number(allTasks.length)} tasks complete`}
              </label>
              <progress id="tutorial-practice-progress" value={completed} max={allTasks.length} />
            </div>
          </div>
        </div>
        <div className="quest-role-bar">
          <label>
            {t("Practice role")}
            <select
              value={progress.track}
              onChange={(event) => {
                setFinished(false);
                setPaused(false);
                setReplaying("");
                setHint(false);
                const track = event.target.value as GuideRole;
                setQuestPreferences({ track });
              }}
            >
              {Object.keys(tracks).map((id) => (
                <option key={id} value={id}>
                  {localizeTrack(id as GuideRole, language).label}
                </option>
              ))}
            </select>
          </label>
          <p>{track.description}</p>
          <a className="tutorial-text-link" href="#quest-preferences">
            {t("Quest settings")}
          </a>
        </div>
        <div className="tutorial-campaign-grid">
          <nav className="tutorial-chapters quest-map" aria-label={t("Practice missions")}>
            {trail.map((entry, index) => {
              const collected = entry.steps.every((task) => earned(task.id));
              const locked = index > furthest;
              const visited = entry.steps.every((task) => passed(task.id));
              return (
                <button
                  type="button"
                  key={entry.id}
                  disabled={locked}
                  aria-current={index === missionIndex ? "step" : undefined}
                  onClick={() => {
                    const first = entry.steps.findIndex((task) => !passed(task.id));
                    openStep(index, Math.max(0, first));
                  }}
                >
                  <span aria-hidden="true">
                    {collected ? (
                      <Check size={17} />
                    ) : locked ? (
                      <LockKeyhole size={15} />
                    ) : (
                      number(index + 1)
                    )}
                  </span>
                  <span>
                    <strong>{entry.title}</strong>
                    <small>
                      {locked
                        ? t("Locked")
                        : collected
                          ? entry.badge
                          : visited
                            ? t("Steps skipped")
                            : bn
                              ? `${number(entry.steps.length)}টি কাজ`
                              : `${number(entry.steps.length)} tasks`}
                    </small>
                  </span>
                </button>
              );
            })}
          </nav>
          <article className="tutorial-stage">
            {paused ? (
              <div className="tutorial-finish">
                <Pause size={32} aria-hidden="true" />
                <h3 ref={heading} tabIndex={-1}>
                  {t("Quest paused")}
                </h3>
                <p>
                  {bn
                    ? `প্রস্তুত হলে “${step.title}” কাজে ফিরে আসুন।`
                    : `Come back to “${step.title}” whenever you’re ready.`}
                </p>
                <div className="tutorial-actions">
                  <button
                    className="tutorial-button"
                    type="button"
                    onClick={() => setPaused(false)}
                  >
                    {t("Resume practice")}
                  </button>
                  <Link className="tutorial-text-link" href="/">
                    {t("Exit to Spice Route")}
                  </Link>
                </div>
              </div>
            ) : finished ? (
              <div className="tutorial-finish">
                <Award size={36} aria-hidden="true" />
                <h3 ref={heading} tabIndex={-1}>
                  {t(
                    badges.length === trail.length ? "Spice Master!" : "You reached the last stop",
                  )}
                </h3>
                <p>
                  {badges.length === trail.length
                    ? t("Cooky and Gingy have signed off on your practice shift.")
                    : t(
                        "Replay a skipped task to earn its points and complete the remaining badges.",
                      )}
                </p>
                <div className="quest-badges">
                  {badges.map((badge) => (
                    <span key={badge.id}>
                      <Award size={15} aria-hidden="true" /> {badge.badge}
                    </span>
                  ))}
                </div>
                <div className="tutorial-actions">
                  {badges.length === trail.length && (
                    <button
                      className="tutorial-button"
                      type="button"
                      onClick={() => window.print()}
                    >
                      <Printer size={17} aria-hidden="true" /> {t("Print certificate")}
                    </button>
                  )}
                  <a className="tutorial-button tutorial-quiet" href="#live-guide">
                    {t("Open Real Setup")}
                  </a>
                  {badges.length === trail.length && (
                    <button
                      className="tutorial-text-button"
                      type="button"
                      onClick={() => {
                        clearPractice();
                        openStep(0, 0);
                      }}
                    >
                      {t("Restart practice")}
                    </button>
                  )}
                </div>
                {badges.length === trail.length && (
                  <section className="quest-certificate">
                    <h2>{t("Spice Quest · Certificate of completion")}</h2>
                    <p>
                      {bn
                        ? `${progress.nickname || t("Spice Route trainee")} ${track.label} হিসেবে অনুশীলন সম্পন্ন করেছেন।`
                        : `${progress.nickname || t("Spice Route trainee")} completed the ${track.label} practice trail.`}
                    </p>
                    <p>
                      {number(completed * pointsPerTask)} {bn ? "অভিজ্ঞতা পয়েন্ট" : "XP"} ·{" "}
                      {number(badges.length)} {bn ? "মসলার পদক" : "spice badges"}
                    </p>
                    <p>{t("Cooky & Gingy")}</p>
                  </section>
                )}
              </div>
            ) : (
              <>
                <div className="tutorial-stage-title">
                  <p>
                    {mission.title} ·{" "}
                    {bn
                      ? `${number(mission.steps.length)}টির মধ্যে কাজ ${number(stepIndex + 1)}`
                      : `Task ${number(stepIndex + 1)} of ${number(mission.steps.length)}`}
                  </p>
                  <h3 ref={heading} tabIndex={-1}>
                    {step.title}
                  </h3>
                  <p className="quest-why">{mission.why}</p>
                </div>
                <GuideDialogue
                  key={step.id + language + String(done)}
                  speaker={done && earned(step.id) ? "Cooky" : step.speaker}
                  language={language}
                  line={
                    done && earned(step.id) ? t("Nicely done. Ready for the next stop?") : step.line
                  }
                  mascots={progress.mascots}
                  pose={done && earned(step.id) ? "celebrate" : "talking"}
                />
                {done && skipped(step.id) ? (
                  <p className="tutorial-hint" role="status">
                    {t("Step skipped. Come back to earn its XP and badge.")}
                  </p>
                ) : (
                  <PracticeExercise
                    key={step.id + String(replaying === step.id)}
                    language={language}
                    step={step}
                    done={done}
                    onSolve={() => {
                      savePracticePosition(mission.id, stepIndex);
                      completeTutorialStep("practice", step.id);
                      questChime(progress.sound);
                      setReplaying("");
                    }}
                  />
                )}
                {done &&
                  earned(step.id) &&
                  stepIndex === mission.steps.length - 1 &&
                  badges.some((badge) => badge.id === mission.id) && (
                    <div className="quest-reward" role="status">
                      <span className="quest-confetti" aria-hidden="true">
                        {spice.map((flake, index) => (
                          <i key={index}>{flake}</i>
                        ))}
                      </span>
                      <Award size={21} aria-hidden="true" /> {t("Badge earned")} · {mission.badge}
                    </div>
                  )}
                {hint && (
                  <p className="tutorial-hint" role="status">
                    {t("Gingy’s hint")} · {step.detail}
                  </p>
                )}
                <div className="tutorial-stage-footer">
                  <button
                    type="button"
                    className="tutorial-text-button"
                    disabled={!stepIndex && !missionIndex}
                    onClick={() => {
                      if (stepIndex) openStep(missionIndex, stepIndex - 1);
                      else openStep(missionIndex - 1, trail[missionIndex - 1].steps.length - 1);
                    }}
                  >
                    <ArrowLeft size={16} aria-hidden="true" /> {t("Back")}
                  </button>
                  <div className="tutorial-actions">
                    {!done && (
                      <button
                        type="button"
                        className="tutorial-text-button"
                        onClick={() => setHint(!hint)}
                      >
                        {t("Hint")}
                      </button>
                    )}
                    <button
                      type="button"
                      className="tutorial-text-button"
                      onClick={() => setPaused(true)}
                    >
                      {t("Pause")}
                    </button>
                    {!done ? (
                      <button
                        type="button"
                        className="tutorial-text-button"
                        onClick={() => {
                          completeTutorialStep("practice", "skip:" + step.id);
                          setReplaying("");
                          next();
                        }}
                      >
                        {t("Skip task")}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="tutorial-text-button"
                          onClick={() => setReplaying(step.id)}
                        >
                          {t("Try again")}
                        </button>
                        <button type="button" className="tutorial-button" onClick={next}>
                          {t(last ? "Finish quest" : "Next task")}{" "}
                          <ArrowRight size={17} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}
          </article>
        </div>
      </section>

      <section className="tutorial-live wrap" id="live-guide" aria-labelledby="live-guide-title">
        <div>
          <p className="tutorial-eyebrow">
            <Flag size={17} aria-hidden="true" /> {t("Real Setup")}
          </p>
          <h2 id="live-guide-title">{t("Take the guides into your workspace.")}</h2>
          <p>
            {t(
              "Use the Help button to find the next task or highlight a control. Spice Quest records supported actions after the workspace confirms them.",
            )}
          </p>
        </div>
        <div className="tutorial-actions">
          {progress.track === "GUEST" ? (
            <Link className="tutorial-button" href="/#demo">
              {t("Try the guest demo")}
            </Link>
          ) : (
            <>
              {progress.track === "OWNER" && (
                <Link
                  className="tutorial-button"
                  href="/register"
                  onClick={() => setGuideEnabled(true)}
                >
                  {t("Guide me from sign-up")} <ArrowRight size={17} aria-hidden="true" />
                </Link>
              )}
              <Link
                className="tutorial-button tutorial-quiet"
                href={track.destination}
                onClick={() => setGuideEnabled(true)}
              >
                {t("Open my workspace")}
              </Link>
            </>
          )}
        </div>
      </section>
      <section className="tutorial-reference wrap" id="lessons" aria-labelledby="tutorial-lessons">
        <p className="tutorial-eyebrow">
          <BookOpen size={17} aria-hidden="true" /> {t("Help library")}
        </p>
        <h2 id="tutorial-lessons">{t("Find a specific task")}</h2>
        <TutorialLibrary role={progress.track} />
        {progress.track === "OWNER" && (
          <QuestPlanGuide language={language} mascots={progress.mascots} />
        )}
      </section>
      <div className="wrap quest-preferences-wrap" id="quest-preferences">
        <QuestPreferencesPanel />
      </div>
    </main>
  );
}
