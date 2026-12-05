"use client";

import { useState } from "react";
import Link from "next/link";
import { Headphones, RotateCcw, Settings2 } from "lucide-react";
import {
  clearBrowserGuide,
  clearPractice,
  setQuestPreferences,
  useTutorialProgress,
} from "../progress";
import { questCopy } from "../locale";
import { QuestPanelControls } from "./quest-panel-controls";
import { resetLiveQuest } from "./quest-sync";
import "../styles/tutorial.css";
import "../styles/quest.css";

export function QuestPreferencesPanel({ compact = false }: { compact?: boolean }) {
  const settings = useTutorialProgress();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const { t } = questCopy(settings.language);
  const [message, setMessage] = useState<"done" | "failed">();
  async function reset() {
    setBusy(true);
    setMessage(undefined);
    try {
      await resetLiveQuest();
      clearBrowserGuide();
      clearPractice();
      setMessage("done");
      setConfirm(false);
    } catch {
      setMessage("failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="quest-preferences"
      aria-label={t("Spice Quest settings")}
      data-compact={compact}
    >
      {!compact && (
        <h2>
          <Settings2 size={19} aria-hidden="true" /> {t("Spice Quest settings")}
        </h2>
      )}
      <div className="quest-switches">
        <label>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => setQuestPreferences({ enabled: e.target.checked })}
          />{" "}
          {t("Show the live coach automatically")}
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.mascots}
            onChange={(e) => setQuestPreferences({ mascots: e.target.checked })}
          />{" "}
          {t("Show Cooky and Gingy")}
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.sound}
            onChange={(e) => setQuestPreferences({ sound: e.target.checked })}
          />{" "}
          {t("Play reward sounds")} <Headphones size={15} aria-hidden="true" />
        </label>
        <label>
          {t("Quest language")}
          <select
            value={settings.language}
            onChange={(e) =>
              setQuestPreferences({ language: e.target.value === "bn" ? "bn" : "en" })
            }
          >
            <option value="en" lang="en">
              English
            </option>
            <option value="bn" lang="bn">
              বাংলা
            </option>
          </select>
        </label>
      </div>
      {!compact && <QuestPanelControls {...settings} />}
      <div className="tutorial-actions">
        <Link
          href="/tutorial#meet-the-guides"
          className="tutorial-text-link"
          onClick={() => setQuestPreferences({ introSeen: false })}
        >
          {t("Replay introduction")}
        </Link>
        <button
          type="button"
          className="tutorial-text-button"
          onClick={() => {
            setConfirm(!confirm);
            setMessage(undefined);
          }}
        >
          <RotateCcw size={15} aria-hidden="true" /> {t("Reset progress")}
        </button>
      </div>
      {confirm && (
        <div className="quest-reset">
          <p>
            {t(
              "Clear your tutorial progress and badges? Your restaurant data and account stay intact.",
            )}
          </p>
          <button
            type="button"
            className="tutorial-button"
            disabled={busy}
            onClick={() => void reset()}
          >
            {t(busy ? "Resetting…" : "Reset tutorial progress")}
          </button>
          <button
            type="button"
            className="tutorial-text-button"
            disabled={busy}
            onClick={() => setConfirm(false)}
          >
            {t("Keep progress")}
          </button>
        </div>
      )}
      {message && (
        <p role="status">
          {t(
            message === "done"
              ? "Your Spice Quest progress has been reset."
              : "Couldn’t reset your saved progress. Check your connection and try again.",
          )}
        </p>
      )}
    </section>
  );
}
