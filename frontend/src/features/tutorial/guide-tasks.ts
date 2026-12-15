import { lessons, type GuideRole, type Lesson } from "./lessons";
import { localizeLesson } from "./locale/content";
import type { QuestLanguage } from "./locale";

// Keep the live workflow separate from sample exercises and public account help.
const sections = [
  {
    en: "Get started",
    bn: "শুরু করুন",
    ids: ["overview", "restaurant", "branch", "manager-locations"],
  },
  {
    en: "Restaurant setup",
    bn: "রেস্তোরাঁ সাজান",
    ids: ["menu", "stock", "table", "staff", "managers", "guest-form"],
  },
  {
    en: "During service",
    bn: "সেবার সময়",
    ids: [
      "visit",
      "waiter-visit",
      "waiter-order",
      "kitchen",
      "waiter-kitchen",
      "waiter-queue",
      "waiter-history",
      "corrections",
      "close-check",
      "history",
    ],
  },
  {
    en: "Reports & feedback",
    bn: "রিপোর্ট ও মতামত",
    ids: ["feedback", "replay", "dishes", "insights"],
  },
  { en: "Administration", bn: "প্রশাসন", ids: ["admin", "admin-payments", "admin-settings"] },
  { en: "Account", bn: "অ্যাকাউন্ট", ids: ["billing", "settings"] },
];

export type GuideTask = Lesson & { section: string };

export function guideTasks(role: GuideRole, language: QuestLanguage): GuideTask[] {
  const byId = new Map(
    lessons.filter((lesson) => lesson.roles?.includes(role)).map((lesson) => [lesson.id, lesson]),
  );
  return sections.flatMap((section) =>
    section.ids.flatMap((id) => {
      const lesson = byId.get(id);
      return lesson ? [{ ...localizeLesson(lesson, language), section: section[language] }] : [];
    }),
  );
}

export function nextTask(tasks: GuideTask[], done: Set<string>, skipped: string[], after?: string) {
  const start = tasks.findIndex((task) => task.id === after) + 1;
  const ordered = [...tasks.slice(start), ...tasks.slice(0, start)];
  return ordered.find((task) => !done.has(task.id) && !skipped.includes(task.id));
}
