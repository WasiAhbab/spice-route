"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CircleHelp,
  Flag,
  Focus,
  Maximize2,
  Minus,
  Settings2,
  X,
} from "lucide-react";
import type { QuestActionFailure } from "../live-actions";
import { guidePage } from "../guide-routes";
import { guideLibrary } from "../help-topics";
import { pageLessons, type GuideRole, type Lesson } from "../lessons";
import { localizeLesson, localizeMission } from "../locale/content";
import { questCopy } from "../locale";
import { QuestLanguageToggle } from "./quest-language-toggle";
import { QuestPanelControls } from "./quest-panel-controls";
import { questsFor } from "../quest-map";
import {
  completeTutorialStep,
  dismissQuestInvite,
  selectLiveLesson,
  setGuideEnabled,
  useTutorialProgress,
} from "../progress";
import { GuideDialogue, questChime } from "./guide-dialogue";
import { GuidePortrait } from "./guide-art";
import { QuestChecklist } from "./quest-checklist";
import { QuestPreferencesPanel } from "./quest-preferences";
import { QuestSpotlight } from "./quest-spotlight";
import { useQuestSync } from "./quest-sync";
import { TutorialLibrary } from "./tutorial-library";
import "../styles/tutorial.css";
import "../styles/quest.css";
import "../styles/quest-experience.css";

const localizedFailure = {
  0: "Check your connection, then retry. For a guest order, use Check submission first.",
  401: "Your session expired. Sign in again and return to this page.",
  402: "An owner can check available capacity in Subscription.",
  403: "Check your role or branch assignment.",
} as const satisfies Record<number, Parameters<ReturnType<typeof questCopy>["t"]>[0]>;

type Setup = { hasRestaurant: boolean; hasBranch: boolean };

export function PageCoach({
  role,
  accountId,
  floating = false,
  inline = false,
  autoOpen = true,
  setup,
}: {
  role?: GuideRole;
  accountId?: string;
  floating?: boolean;
  inline?: boolean;
  autoOpen?: boolean;
  setup?: Setup;
}) {
  const path = guidePage(usePathname());
  const available = pageLessons(path, role);
  const progress = useTutorialProgress();
  useQuestSync(accountId);
  if (!available.length) return null;
  return (
    <Coach
      key={path + (role ?? "")}
      available={available}
      role={role}
      progress={progress}
      floating={floating}
      inline={inline}
      autoOpen={autoOpen}
      accountId={accountId}
      setup={setup}
    />
  );
}

function Coach({
  available,
  progress,
  role,
  floating,
  inline,
  autoOpen,
  accountId,
  setup,
}: {
  available: readonly Lesson[];
  progress: ReturnType<typeof useTutorialProgress>;
  role?: GuideRole;
  floating: boolean;
  inline: boolean;
  autoOpen: boolean;
  accountId?: string;
  setup?: Setup;
}) {
  const [override, setOverride] = useState<boolean>();
  const [selected, setSelected] = useState<string>();
  const [view, setView] = useState<"lesson" | "checklist" | "search" | "settings">("lesson");
  const [hint, setHint] = useState<"step" | "branch" | "missing">();
  const [minimized, setMinimized] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const minimizeButton = useRef<HTMLButtonElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const focusMinimizedChange = useRef(false);
  const [spotlight, setSpotlight] = useState<HTMLElement | null>(null);
  const [celebration, setCelebration] = useState("");
  const [failure, setFailure] = useState<QuestActionFailure>();
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const manuallyOpened = useRef(false);
  const open = override ?? (autoOpen && progress.enabled);
  const guideRole = role ?? progress.track;
  const trail = questsFor(guideRole);
  const complete = (item: Lesson) =>
    progress.guided.includes(item.id) || progress.verified.includes(item.id);
  const settled = (item: Lesson) => complete(item) || progress.skipped.includes(item.id);
  const language = progress.language;
  const { t, bn } = questCopy(language);
  const selectedLesson =
    available.find((item) => item.id === selected) ??
    available.find((item) => item.id === progress.liveLesson && !settled(item)) ??
    available.find((item) => !settled(item)) ??
    available[0];
  const active = localizeLesson(selectedLesson, language);
  const mission = trail.find((item) => item.lessons.includes(active.id));
  const index = available.indexOf(selectedLesson);
  const eligible = guideLibrary(role);
  const recommendedId =
    setup && role === "OWNER"
      ? !setup.hasRestaurant
        ? "restaurant"
        : !setup.hasBranch
          ? "branch"
          : undefined
      : undefined;
  const recommend =
    eligible.find((item) => item.id === recommendedId) ??
    (accountId
      ? trail
          .flatMap((stop) => stop.lessons)
          .map((id) => eligible.find((item) => item.id === id))
          .find(
            (item) =>
              item &&
              item.page !== active.page &&
              item.page !== "/register" &&
              !item.page.includes("*") &&
              ![
                "/confirm-email",
                "/reset-password",
                "/forgot-password",
                "/login",
                "/waiter/login",
                "/admin/login",
              ].includes(item.page) &&
              !settled(item),
          )
      : undefined);
  const hintText =
    hint === "step"
      ? active.steps[0]
      : hint === "branch"
        ? t(
            "This action needs an available branch. Add one under Restaurants or ask the owner for a branch assignment.",
          )
        : hint === "missing"
          ? t(
              "The control may still be loading, or this page may need a table, ticket, branch, or permission first. Check the lesson steps and retry when it appears.",
            )
          : "";
  const issue =
    failure &&
    (bn
      ? t(
          localizedFailure[failure.status as keyof typeof localizedFailure] ??
            "The workspace could not complete this action. Check the message on the page and try again.",
        )
      : failure.message);

  useEffect(() => {
    if (!focusMinimizedChange.current) return;
    focusMinimizedChange.current = false;
    (minimized ? expandButton : minimizeButton).current?.focus({ preventScroll: true });
  }, [minimized]);
  const endSpotlight = useCallback(() => setSpotlight(null), []);

  useEffect(() => {
    if (open && manuallyOpened.current) {
      heading.current?.focus();
      manuallyOpened.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (!progress.enabled || !accountId || progress.accountId !== accountId || role !== "OWNER")
      return;
    if (setup?.hasRestaurant) completeTutorialStep("verified", "restaurant");
    if (setup?.hasBranch) completeTutorialStep("verified", "branch");
  }, [
    accountId,
    role,
    progress.accountId,
    progress.enabled,
    setup?.hasRestaurant,
    setup?.hasBranch,
  ]);

  useEffect(() => {
    if (!progress.enabled) return;
    function succeeded(event: Event) {
      const id = (event as CustomEvent<string>).detail;
      const lesson = available.find((item) => item.id === id);
      if (!lesson) return;
      setSelected(lesson.id);
      setCelebration(lesson.title);
      setFailure(undefined);
      setSpotlight(null);
      if (!inline) setOverride(true);
      questChime(progress.sound);
    }
    function rejected(event: Event) {
      const detail = (event as CustomEvent<QuestActionFailure>).detail;
      if (available.some((item) => item.id === detail.id)) setFailure(detail);
    }
    window.addEventListener("spice-route:quest-success", succeeded);
    window.addEventListener("spice-route:quest-failure", rejected);
    return () => {
      window.removeEventListener("spice-route:quest-success", succeeded);
      window.removeEventListener("spice-route:quest-failure", rejected);
    };
  }, [available, inline, progress.enabled, progress.sound]);

  function openCoach() {
    manuallyOpened.current = true;
    setMinimized(false);
    setOverride(true);
    if (accountId) dismissQuestInvite(accountId);
  }

  function close(restoreFocus = true) {
    setOverride(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function choose(id: string) {
    setSelected(id);
    setFailure(undefined);
    setCelebration("");
    setHint(undefined);
    if (progress.enabled) selectLiveLesson(id);
  }

  function showControl() {
    const target = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-tutorial~="${active.target}"]`),
    ).find((element) => element.getClientRects().length > 0 && !element.matches(":disabled"));
    if (!target) {
      const missingBranch =
        setup && !setup.hasBranch && active.id !== "restaurant" && active.id !== "branch";
      setHint(missingBranch ? "branch" : "missing");
      return;
    }
    if (progress.enabled) selectLiveLesson(active.id);
    setSpotlight(target);
    close(false);
    target.scrollIntoView({ behavior: "instant", block: "center" });
    const focus = target.matches("input, button, a, select, textarea")
      ? target
      : target.querySelector<HTMLElement>(
          "input:not(:disabled), button:not(:disabled), select:not(:disabled), a[href]",
        );
    (focus ?? trigger.current)?.focus({ preventScroll: true });
  }

  function pause() {
    setGuideEnabled(false);
    setSpotlight(null);
    close();
  }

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
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close() : openCoach())}
      >
        {progress.mascots && !floating ? (
          <span className="quest-help-mascot">
            <GuidePortrait speaker="Gingy" />
          </span>
        ) : (
          <CircleHelp size={19} aria-hidden="true" />
        )}
        <span>{t("Help")}</span>
      </button>
      {spotlight && (
        <QuestSpotlight
          target={spotlight}
          language={language}
          label={`${t(active.speaker)} · ${active.title}`}
          onEnd={endSpotlight}
        />
      )}
      {open && (
        <aside
          className="tutorial-coach"
          id={panelId}
          data-size={progress.panelSize}
          data-side={progress.panelSide}
          data-minimized={minimized}
          aria-labelledby={`${panelId}-title`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          }}
        >
          <header className="tutorial-coach-head">
            <div className="quest-coach-title">
              {progress.mascots ? (
                <GuidePortrait speaker="Cooky" />
              ) : (
                <Flag size={19} aria-hidden="true" />
              )}
              <h2 ref={heading} id={`${panelId}-title`} tabIndex={-1}>
                {t("Spice Quest")}
              </h2>
            </div>
            <div className="quest-coach-tools">
              {minimized ? (
                <button
                  ref={expandButton}
                  className="tutorial-icon-button"
                  type="button"
                  aria-label={t("Expand guide")}
                  title={t("Expand guide")}
                  onClick={() => {
                    focusMinimizedChange.current = true;
                    setMinimized(false);
                  }}
                >
                  <Maximize2 size={18} aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    className="tutorial-icon-button"
                    type="button"
                    aria-label={t("Adjust the guide")}
                    title={t("Adjust the guide")}
                    aria-expanded={adjusting}
                    aria-controls={`${panelId}-layout`}
                    onClick={() => setAdjusting(!adjusting)}
                  >
                    <Settings2 size={19} aria-hidden="true" />
                  </button>
                  <button
                    ref={minimizeButton}
                    className="tutorial-icon-button"
                    type="button"
                    aria-label={t("Minimize guide")}
                    title={t("Minimize guide")}
                    onClick={() => {
                      focusMinimizedChange.current = true;
                      setMinimized(true);
                    }}
                  >
                    <Minus size={20} aria-hidden="true" />
                  </button>
                </>
              )}
              <button
                className="tutorial-icon-button"
                type="button"
                aria-label={t("Close help")}
                onClick={() => close()}
              >
                <X size={21} aria-hidden="true" />
              </button>
            </div>
          </header>
          <div className="tutorial-coach-scroll" hidden={minimized}>
            <div className="quest-coach-mode">
              <div>
                <span>{t(progress.enabled ? "Real Setup · on" : "Page help")}</span>
                <small>{t(accountId ? "Signed-in progress" : "Browser progress")}</small>
              </div>
              <QuestLanguageToggle language={language} />
            </div>
            <div id={`${panelId}-layout`} hidden={!adjusting}>
              <QuestPanelControls {...progress} />
            </div>
            <nav className="tutorial-coach-tabs" aria-label={t("Help views")}>
              <button
                type="button"
                aria-pressed={view === "lesson"}
                onClick={() => setView("lesson")}
              >
                {t("This page")}
              </button>
              {accountId && (
                <button
                  type="button"
                  aria-pressed={view === "checklist"}
                  onClick={() => setView("checklist")}
                >
                  {t("Checklist")}
                </button>
              )}
              <button
                type="button"
                aria-pressed={view === "search"}
                onClick={() => setView("search")}
              >
                {t("Find an answer")}
              </button>
              <button
                type="button"
                aria-pressed={view === "settings"}
                onClick={() => setView("settings")}
                aria-label={t("Quest settings")}
              >
                <Settings2 size={15} aria-hidden="true" />
              </button>
            </nav>
            {view === "checklist" ? (
              <QuestChecklist
                role={guideRole}
                language={language}
                eligible={eligible}
                currentPage={active.page}
                completed={[...progress.guided, ...progress.verified]}
                skipped={progress.skipped}
                onChoose={(lesson) => {
                  if (lesson.page === active.page) choose(lesson.id);
                  else selectLiveLesson(lesson.id);
                  setView("lesson");
                }}
              />
            ) : view === "settings" ? (
              <QuestPreferencesPanel compact />
            ) : view === "search" ? (
              <TutorialLibrary compact role={role} candidates={eligible} />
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
                <div className="tutorial-coach-lesson" key={active.id}>
                  <h3>{active.title}</h3>
                  {mission && (
                    <p className="quest-coach-why">{localizeMission(mission, language).why}</p>
                  )}
                  <GuideDialogue
                    key={active.id + progress.language + String(!!celebration) + String(!!failure)}
                    speaker={failure ? "Gingy" : celebration ? "Cooky" : active.speaker}
                    language={language}
                    line={
                      failure
                        ? t("That action hasn’t finished. Check the message and try again.")
                        : celebration
                          ? t("Nicely done. Spice Route confirmed that action.")
                          : active.line
                    }
                    mascots={progress.mascots}
                    pose={failure ? "worried" : celebration ? "celebrate" : "talking"}
                  />
                  <ol>
                    {active.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
                {(hintText || issue) && (
                  <p className="tutorial-hint" role="status">
                    {issue || hintText}
                  </p>
                )}
                {settled(active) ? (
                  <p className="tutorial-guide-status" role="status">
                    <Check size={16} aria-hidden="true" />
                    {progress.verified.includes(active.id)
                      ? t("Action completed in Spice Route")
                      : progress.skipped.includes(active.id) && !complete(active)
                        ? t("Step skipped")
                        : t("Lesson read")}
                  </p>
                ) : active.verified && progress.enabled ? (
                  <p className="tutorial-guide-status" role="status">
                    {t("Waiting for the workspace to confirm this action.")}
                  </p>
                ) : null}
                <div className="tutorial-actions tutorial-coach-actions">
                  {active.target && (
                    <button
                      type="button"
                      className="tutorial-button tutorial-quiet"
                      onClick={showControl}
                    >
                      <Focus size={16} aria-hidden="true" /> {t("Show me where")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="tutorial-text-button"
                    aria-pressed={hint === "step"}
                    onClick={() => setHint(hint === "step" ? undefined : "step")}
                  >
                    {t("Hint")}
                  </button>
                  {!settled(active) && (
                    <button
                      type="button"
                      className="tutorial-text-button"
                      onClick={() => {
                        setSelected(active.id);
                        completeTutorialStep(active.verified ? "skipped" : "guided", active.id);
                      }}
                    >
                      {t(active.verified ? "Skip step" : "Mark read")}
                    </button>
                  )}
                </div>
                <div className="tutorial-actions">
                  {index > 0 && (
                    <button
                      className="tutorial-text-button"
                      type="button"
                      onClick={() => choose(available[index - 1].id)}
                    >
                      <ArrowLeft size={15} aria-hidden="true" /> {t("Back")}
                    </button>
                  )}
                  {(settled(active) || !progress.enabled) && available[index + 1] && (
                    <button
                      className="tutorial-text-button tutorial-next-link"
                      type="button"
                      onClick={() => choose(available[index + 1].id)}
                    >
                      {t("Next topic")} <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
                {recommend && recommend.page !== active.page && (
                  <Link
                    className="tutorial-text-link tutorial-next-link"
                    href={recommend.page}
                    onClick={() => selectLiveLesson(recommend.id)}
                  >
                    {t("Suggested next")} · {localizeLesson(recommend, language).title}{" "}
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                )}
              </>
            )}
          </div>
          <footer className="tutorial-coach-footer" hidden={minimized}>
            {progress.enabled ? (
              <button className="tutorial-text-button" type="button" onClick={pause}>
                {t("Pause guide")}
              </button>
            ) : (
              <button
                className="tutorial-text-button"
                type="button"
                onClick={() => {
                  setOverride(true);
                  setGuideEnabled(true);
                }}
              >
                {t("Start Real Setup")}
              </button>
            )}
            <Link className="tutorial-text-link" href="/tutorial">
              {t("Quest map")}
            </Link>
          </footer>
        </aside>
      )}
    </div>
  );
}
