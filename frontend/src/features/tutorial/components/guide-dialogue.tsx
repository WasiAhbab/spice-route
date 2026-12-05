"use client";

import { useEffect, useMemo, useState } from "react";
import { GuidePortrait } from "./guide-art";
import { questCopy, type QuestLanguage } from "../locale";
import type { GuideSpeaker } from "../lessons";

export function GuideDialogue({
  speaker,
  line,
  language = "en",
  mascots = true,
  pose = "talking",
  animate = true,
}: {
  speaker: GuideSpeaker;
  line: string;
  language?: QuestLanguage;
  mascots?: boolean;
  pose?: "talking" | "pointing" | "thinking" | "celebrate" | "worried" | "idle";
  animate?: boolean;
}) {
  const [count, setCount] = useState(0);
  const [reduced, setReduced] = useState(false);
  const { t } = questCopy(language);
  const characters = useMemo(
    () =>
      typeof Intl.Segmenter === "function"
        ? Array.from(new Intl.Segmenter(language).segment(line), ({ segment }) => segment)
        : [line],
    [language, line],
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    if (!animate || reduced || count >= characters.length) return;
    const timer = window.setTimeout(() => setCount(Math.min(characters.length, count + 8)), 32);
    return () => window.clearTimeout(timer);
  }, [animate, characters.length, count, reduced]);

  const typing = animate && !reduced && count < characters.length;
  return (
    <div className="quest-dialogue" data-pose={pose} lang={language}>
      {mascots && <GuidePortrait speaker={speaker} />}
      <div className="quest-bubble">
        <strong>{t(speaker)}</strong>
        <span className="motion-sr-status">{line}</span>
        {typing ? (
          <button
            type="button"
            className="quest-dialogue-text"
            aria-label={t("Reveal full dialogue")}
            onClick={() => setCount(characters.length)}
          >
            <span aria-hidden="true">
              {characters.slice(0, Math.max(count, 8)).join("")}
              <span className="quest-cursor"> ▍</span>
            </span>
          </button>
        ) : (
          <p aria-hidden="true">{line}</p>
        )}
      </div>
      {mascots && (
        <div className="quest-reactor">
          <GuidePortrait speaker={speaker === "Cooky" ? "Gingy" : "Cooky"} />
        </div>
      )}
    </div>
  );
}

export function questChime(sound: boolean) {
  if (!sound || typeof window.AudioContext !== "function") return;
  try {
    const audio = new AudioContext();
    const gain = audio.createGain();
    gain.connect(audio.destination);
    gain.gain.value = 0.035;
    [523.25, 659.25, 783.99].forEach((frequency, index) => {
      const tone = audio.createOscillator();
      tone.frequency.value = frequency;
      tone.connect(gain);
      tone.start(audio.currentTime + index * 0.075);
      tone.stop(audio.currentTime + index * 0.075 + 0.12);
      if (index === 2) tone.onended = () => void audio.close().catch(() => {});
    });
  } catch {
    /* The quest remains playable when sound is unavailable. */
  }
}
