"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowRight, BookOpen, CheckCheck, CircleHelp, ListChecks } from "lucide-react";
import { guidePage } from "../guide-routes";
import { guideTasks, nextTask, type GuideTask } from "../guide-tasks";
import { pageLessons, type GuideRole, type Lesson } from "../lessons";
import type { QuestActionFailure } from "../live-actions";
import { localizeLesson } from "../locale/content";
import { questCopy } from "../locale";
import {
  completeTutorialStep,
  selectLiveLesson,
  setGuideEnabled,
  setGuideState,
  useTutorialProgress,
} from "../progress";
import { questChime } from "./guide-dialogue";
import { GuideHeader } from "./guide-header";
import { GuideLesson } from "./guide-lesson";
import { QuestChecklist } from "./quest-checklist";
import { QuestPreferencesPanel } from "./quest-preferences";
import { QuestSpotlight } from "./quest-spotlight";
import { useQuestSync } from "./quest-sync";
import { TutorialLibrary } from "./tutorial-library";
import "../styles/tutorial.css";
import "../styles/quest.css";
import "../styles/quest-experience.css";
import "../styles/restaurant-guide.css";

type Props = {
  role?: GuideRole;
  accountId?: string;
  section?: string;
  floating?: boolean;
  inline?: boolean;
  autoOpen?: boolean;
  setup?: { hasRestaurant: boolean; hasBranch: boolean };
};

type View = "lesson" | "checklist" | "faq" | "settings";

export function PageCoach(props: Props) {
  const path = guidePage(usePathname());
  useQuestSync(props.accountId);
  const available = pageLessons(path, props.role);
  if (!available.length) return null;
  return (
    <Coach
      {...props}
      key={[props.accountId, path, props.section].join(":")}
      available={available}
    />
  );
}

const sectionTopics: Record<string, string> = {
  service: "waiter-queue",
  order: "waiter-order",
  floor: "waiter-visit",
  kitchen: "waiter-kitchen",
  history: "waiter-history",
  overview: "admin",
  payments: "admin-payments",
  settings: "admin-settings",
  activity: "admin-settings",
  notices: "admin-settings",
};

function Coach({
  available,
  role,
  accountId,
  section,
  floating = false,
  inline = false,
  autoOpen = true,
  setup,
}: Props & { available: Lesson[] }) {
  const progress = useTutorialProgress();
  const { language } = progress;
  const { t, bn, number } = questCopy(language);
  const [manual, setManual] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [view, setView] = useState<View>("lesson");
  const [minimized, setMinimized] = useState(false);
  const [spotlight, setSpotlight] = useState<HTMLElement | null>(null);
  const [lastStep, setLastStep] = useState<string>();
  const [issue, setIssue] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const open = accountId
    ? progress.guides[accountId] === "open"
    : manual || (autoOpen && progress.enabled && !progress.accountId);
  const tasks = accountId && role ? guideTasks(role, language) : [];
  const completed = new Set([...progress.guided, ...progress.verified]);
  const doneCount = tasks.filter((task) => completed.has(task.id)).length;
  const next = nextTask(tasks, completed, progress.skipped, lastStep);
  const pending = (lesson: Lesson) =>
    !completed.has(lesson.id) && !progress.skipped.includes(lesson.id);
  const current =
    available.find((item) => item.id === selected) ??
    available.find((item) => section && item.id === sectionTopics[section]) ??
    available.find((item) => item.id === progress.liveLesson) ??
    available.find(pending) ??
    available[0];
  const active = localizeLesson(current, language);
  const endSpotlight = useCallback(() => setSpotlight(null), []);
  const suggested = active.id === next?.id ? undefined : next;
  const done = completed.has(active.id);
  const later = progress.skipped.includes(active.id);
  const focusNext = view === "checklist" ? next : suggested;

  useEffect(() => {
    if (!open || !accountId || progress.accountId !== accountId || role !== "OWNER") return;
    if (setup?.hasRestaurant) completeTutorialStep("verified", "restaurant");
    if (setup?.hasBranch) completeTutorialStep("verified", "branch");
  }, [accountId, role, progress.accountId, open, setup?.hasRestaurant, setup?.hasBranch]);

  useEffect(() => {
    if (!open) return;
    function succeeded(event: Event) {
      const id = (event as CustomEvent<string>).detail;
      if (!available.some((item) => item.id === id)) return;
      setSelected(id);
      setLastStep(id);
      setIssue(undefined);
      setSpotlight(null);
      questChime(progress.sound);
    }
    function rejected(event: Event) {
      const failure = (event as CustomEvent<QuestActionFailure>).detail;
      if (!available.some((item) => item.id === failure.id)) return;
      setSelected(failure.id);
      setIssue(
        bn
          ? t(
              "The workspace could not complete this action. Check the message on the page and try again.",
            )
          : failure.message,
      );
    }
    window.addEventListener("spice-route:quest-success", succeeded);
    window.addEventListener("spice-route:quest-failure", rejected);
    return () => {
      window.removeEventListener("spice-route:quest-success", succeeded);
      window.removeEventListener("spice-route:quest-failure", rejected);
    };
  }, [available, bn, open, progress.sound, t]);

  useEffect(() => {
    if (!open || minimized) return;
    const panel = scroll.current;
    if (!panel) return;
    panel.scrollTop = 0;
    if (view === "checklist") {
      const row = panel.querySelector('[aria-current="step"]');
      if (row)
        panel.scrollTop = Math.max(
          0,
          row.getBoundingClientRect().top - panel.getBoundingClientRect().top - 72,
        );
    }
  }, [open, view, minimized, active.id, next?.id]);

  function close() {
    setSpotlight(null);
    setManual(false);
    setMinimized(false);
    if (accountId) setGuideState(accountId, "closed");
    else if (progress.enabled) setGuideEnabled(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function show() {
    setSpotlight(null);
    setMinimized(false);
    setView("lesson");
    if (accountId) setGuideState(accountId, "open");
    else setManual(true);
    requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
  }

  function choose(id: string) {
    setSelected(id);
    setIssue(undefined);
    if (accountId || progress.enabled) selectLiveLesson(id);
    setView("lesson");
  }

  function chooseTask(task: GuideTask) {
    if (task.page === active.page) choose(task.id);
    else selectLiveLesson(task.id);
  }

  function showControl(target: HTMLElement | null) {
    if (!target) {
      const branchMissing =
        setup && !setup.hasBranch && !["restaurant", "branch"].includes(active.id);
      setIssue(
        branchMissing
          ? t(
              "This action needs an available branch. Add one under Restaurants or ask the owner for a branch assignment.",
            )
          : bn
            ? "এই বোতামটি এখন নেই। বাকি ধাপ ও পাতার বার্তা দেখুন।"
            : "This control isn’t available yet. Check the remaining steps and the page message.",
      );
      return;
    }
    setIssue(undefined);
    setMinimized(true);
    setSpotlight(target);
    target.scrollIntoView({ behavior: "instant", block: "center" });
    const focus = target.matches("input, button, a, select, textarea")
      ? target
      : target.querySelector<HTMLElement>("input:enabled, button:enabled, select:enabled, a[href]");
    focus?.focus({ preventScroll: true });
  }

  const nextContent = focusNext && (
    <>
      <span>
        <small>
          {bn ? "পরবর্তী" : "Up next"} · {focusNext.screen}
        </small>
        {focusNext.title}
      </span>
      <ArrowRight size={18} aria-hidden="true" />
    </>
  );

  return (
    <div
      className="tutorial-widget"
      data-floating={floating}
      data-placement={inline ? "inline" : undefined}
      data-side={inline ? progress.panelSide : undefined}
      lang={language}
      data-quest-locale={language}
    >
      <button
        ref={trigger}
        className="tutorial-trigger"
        type="button"
        aria-expanded={open && !minimized}
        aria-controls={open ? panelId : undefined}
        onClick={open && !minimized ? close : show}
      >
        <CircleHelp size={18} aria-hidden="true" />
        {t("Help")}
      </button>
      {open && spotlight && (
        <QuestSpotlight
          onDismiss={close}
          target={spotlight}
          language={language}
          label={active.title}
          onEnd={endSpotlight}
        />
      )}
      {open && !spotlight && (
        <aside
          className="tutorial-coach"
          ref={panelRef}
          tabIndex={-1}
          id={panelId}
          data-size={progress.panelSize}
          data-side={progress.panelSide}
          data-minimized={minimized}
          aria-label={t("Restaurant guide")}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          }}
        >
          <GuideHeader
            language={language}
            mascots={progress.mascots}
            minimized={minimized}
            done={done}
            settings={view === "settings"}
            close={close}
            setMinimized={setMinimized}
            onSettings={() => setView(view === "settings" ? "lesson" : "settings")}
          />
          {!minimized && (
            <>
              <nav className="tutorial-coach-tabs" aria-label={t("Help views")}>
                <button
                  type="button"
                  aria-pressed={view === "lesson"}
                  onClick={() => setView("lesson")}
                >
                  <BookOpen size={16} aria-hidden="true" />
                  {t("This page")}
                </button>
                {accountId ? (
                  <button
                    type="button"
                    aria-pressed={view === "checklist"}
                    onClick={() => setView("checklist")}
                  >
                    <ListChecks size={16} aria-hidden="true" />
                    {t("Checklist")} {number(doneCount)}/{number(tasks.length)}
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-pressed={view === "faq"}
                    onClick={() => setView("faq")}
                  >
                    {t("FAQ")}
                  </button>
                )}
              </nav>
              {accountId && (
                <progress
                  className="guide-progress"
                  aria-label={t("Checklist")}
                  value={doneCount}
                  max={tasks.length}
                />
              )}
              <div ref={scroll} className="tutorial-coach-scroll">
                {view === "settings" ? (
                  <QuestPreferencesPanel compact />
                ) : view === "faq" && !accountId ? (
                  <TutorialLibrary compact role={role} />
                ) : view === "checklist" ? (
                  <QuestChecklist
                    language={language}
                    tasks={tasks}
                    currentPage={active.page}
                    completed={completed}
                    skipped={progress.skipped}
                    next={next}
                    onChoose={chooseTask}
                  />
                ) : (
                  <>
                    {available.length > 1 && (
                      <label className="tutorial-topic">
                        {t("Topic")}
                        <select value={active.id} onChange={(event) => choose(event.target.value)}>
                          {available.map((item) => (
                            <option key={item.id} value={item.id}>
                              {localizeLesson(item, language).title}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <GuideLesson
                      key={active.id}
                      lesson={active}
                      tracking={!!accountId || progress.enabled}
                      language={language}
                      done={done}
                      skipped={later}
                      issue={issue}
                      onHighlight={showControl}
                      onFinish={() => {
                        setSelected(active.id);
                        setLastStep(active.id);
                        setIssue(undefined);
                        completeTutorialStep(active.verified ? "skipped" : "guided", active.id);
                        if (!active.verified) questChime(progress.sound);
                      }}
                    />
                  </>
                )}
              </div>
              {focusNext &&
                (view === "checklist" || (view === "lesson" && (done || later))) &&
                (focusNext.page === active.page ? (
                  <button
                    className="guide-next"
                    type="button"
                    onClick={() => chooseTask(focusNext)}
                  >
                    {nextContent}
                  </button>
                ) : (
                  <Link
                    className="guide-next"
                    href={focusNext.page}
                    onClick={() => chooseTask(focusNext)}
                  >
                    {nextContent}
                  </Link>
                ))}
              {accountId && !next && view !== "settings" && (
                <p className="guide-summary" role="status">
                  <CheckCheck size={18} aria-hidden="true" />
                  {doneCount === tasks.length
                    ? bn
                      ? "সব কাজ সম্পন্ন"
                      : "All tasks complete"
                    : bn
                      ? "বাকি কাজ তালিকায় আছে"
                      : "Return to the checklist for saved tasks."}
                </p>
              )}
            </>
          )}
        </aside>
      )}
    </div>
  );
}
