"use client";

import Link from "next/link";
import { ArrowRight, Check, Circle, Clock3 } from "lucide-react";
import type { GuideTask } from "../guide-tasks";
import { questCopy, type QuestLanguage } from "../locale";

type Props = {
  language: QuestLanguage;
  tasks: GuideTask[];
  currentPage: string;
  completed: Set<string>;
  skipped: string[];
  next?: GuideTask;
  onChoose: (lesson: GuideTask) => void;
};

export function QuestChecklist({
  language,
  tasks,
  currentPage,
  completed,
  skipped,
  next,
  onChoose,
}: Props) {
  const { t, bn } = questCopy(language);
  return (
    <ol className="guide-list" aria-label={t("Checklist")}>
      {tasks.map((task, index) => {
        const done = completed.has(task.id);
        const later = !done && skipped.includes(task.id);
        const current = next?.id === task.id;
        const Icon = done ? Check : later ? Clock3 : Circle;
        const content = (
          <>
            <Icon size={17} aria-label={t(done ? "Completed" : later ? "Skipped" : "Available")} />
            <span>{task.title}</span>
            {current && <small>{bn ? "পরবর্তী" : "Next"}</small>}
            {later && <small>{bn ? "পরে" : "Later"}</small>}
            {task.page !== currentPage && <ArrowRight size={15} aria-hidden="true" />}
          </>
        );
        return (
          <li key={task.id} data-done={done} aria-current={current ? "step" : undefined}>
            {tasks[index - 1]?.section !== task.section && <h3>{task.section}</h3>}
            {task.page === currentPage ? (
              <button type="button" onClick={() => onChoose(task)}>
                {content}
              </button>
            ) : (
              <Link href={task.page} onClick={() => onChoose(task)}>
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
