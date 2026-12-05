import type { GuideRole, Lesson } from "../lessons";
import type { PracticeStep } from "../practice";
import { tracks, type questsFor } from "../quest-map";
import { lessonsBn } from "./lessons-bn";
import { missionsBn, practiceBn } from "./practice-bn";
import type { QuestLanguage } from ".";

export function localizeLesson(lesson: Lesson, language: QuestLanguage): Lesson {
  const copy = language === "bn" ? lessonsBn[lesson.id] : undefined;
  if (!copy) return lesson;
  const [title, screen, line, ...steps] = copy;
  return { ...lesson, title, screen, line, steps };
}

export function localizeMission<
  T extends Pick<ReturnType<typeof questsFor>[number], "id" | "title" | "why" | "badge">,
>(mission: T, language: QuestLanguage): T {
  const copy = language === "bn" ? missionsBn[mission.id] : undefined;
  if (!copy) return mission;
  const [title, badge, why] = copy;
  return { ...mission, title, badge, why };
}

export function localizeTask(step: PracticeStep, language: QuestLanguage): PracticeStep {
  const copy = language === "bn" ? practiceBn[step.id] : undefined;
  if (!copy) return step;
  const [title, scene, detail, success, labels, statesOrHints, line = detail] = copy;
  let exercise = step.exercise;
  if (labels) {
    switch (exercise.kind) {
      case "choices":
        exercise = {
          ...exercise,
          options: labels.map((label, index) => ({
            label,
            hint: statesOrHints?.[index] || "পরিস্থিতিটি আরেকবার দেখে অন্যটি বেছে নিন।",
          })),
        };
        break;
      case "actions":
        exercise = { ...exercise, labels, states: statesOrHints ?? exercise.states };
        break;
      case "field":
        exercise = {
          ...exercise,
          label: labels[0],
          button: labels[1],
          example: labels[2] ?? exercise.example,
        };
        break;
    }
  }
  return { ...step, title, scene, detail, success, line, exercise };
}

const tracksBn: Record<GuideRole, readonly [string, string]> = {
  OWNER: ["মালিক", "শাখা সাজান, কর্মীদের দায়িত্ব দিন এবং নিজের রেস্তোরাঁ চালান।"],
  MANAGER: ["ম্যানেজার", "নিজের দায়িত্বে থাকা শাখার সেবা ও মতামত পরিচালনা করুন।"],
  WAITER: ["ওয়েটার", "অর্ডার নিন, টেবিলের ভিজিট সামলান এবং প্রস্তুত খাবার পরিবেশন করুন।"],
  GUEST: ["অতিথি", "মেনু দেখুন, টেবিলে অর্ডার দিন এবং মতামত জানান।"],
  ADMIN: ["প্ল্যাটফর্ম অ্যাডমিন", "প্ল্যাটফর্মের কার্যক্রম, অ্যাকাউন্টের প্রবেশাধিকার ও পেমেন্ট দেখুন।"],
};

export function localizeTrack(role: GuideRole, language: QuestLanguage) {
  const track = tracks[role];
  if (language === "en") return track;
  const [label, description] = tracksBn[role];
  return { ...track, label, description };
}
