"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Check, Circle, Star } from "lucide-react";
import { normalizeQuestDigits, questCopy, type QuestLanguage } from "../locale";
import type { PracticeStep } from "../practice";

export function PracticeExercise({
  language,
  step,
  done,
  onSolve,
}: {
  language: QuestLanguage;
  step: PracticeStep;
  done: boolean;
  onSolve: () => void;
}) {
  const { bn, t, number } = questCopy(language);
  const [attempt, setAttempt] = useState<
    { field: "price" | "empty" | "code" | "email" } | { choice: number }
  >();
  const [phase, setPhase] = useState(0);
  const [rating, setRating] = useState(0);
  const [value, setValue] = useState("");
  const exercise = step.exercise;

  function submitField(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (exercise.kind !== "field") return;
    const input = value.trim();
    const numeric = normalizeQuestDigits(input);
    if (
      !input ||
      (exercise.format === "price" && (!Number.isFinite(Number(numeric)) || Number(numeric) <= 0))
    ) {
      setAttempt({ field: exercise.format === "price" ? "price" : "empty" });
    } else if (exercise.format === "code" && numeric !== normalizeQuestDigits(exercise.example)) {
      setAttempt({ field: "code" });
    } else if (step.id === "practice-email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input)) {
      setAttempt({ field: "email" });
    } else {
      onSolve();
    }
  }

  return (
    <section className="tutorial-exercise" aria-label={t("Practice task")}>
      <div className="tutorial-scene">
        <span>{step.scene}</span>
        <p>{step.detail}</p>
      </div>
      {done ? (
        <div className="tutorial-success" role="status">
          <Check size={21} aria-hidden="true" />
          <p>{step.success}</p>
        </div>
      ) : (
        <>
          {exercise.kind === "choices" && (
            <div className="tutorial-options">
              {exercise.options.map((option, index) => (
                <button
                  className="tutorial-option"
                  type="button"
                  key={index}
                  onClick={() =>
                    index === exercise.answer ? onSolve() : setAttempt({ choice: index })
                  }
                >
                  <Circle size={15} aria-hidden="true" /> {option.label}
                </button>
              ))}
            </div>
          )}
          {exercise.kind === "actions" && (
            <div className="tutorial-action-stages">
              <ol className="quest-stage-track" aria-label={t("Practice workflow")}>
                {exercise.states.map((state, index) => (
                  <li
                    key={index}
                    data-state={index < phase ? "done" : index === phase ? "current" : "next"}
                    aria-current={index === phase ? "step" : undefined}
                  >
                    <span>
                      {index < phase ? <Check size={13} aria-hidden="true" /> : number(index + 1)}
                    </span>
                    {state}
                  </li>
                ))}
              </ol>
              <p aria-live="polite">
                <span className="tutorial-stage-dot" /> {exercise.states[phase]}
              </p>
              <button
                className="tutorial-button"
                type="button"
                onClick={() => {
                  if (phase + 1 === exercise.labels.length) onSolve();
                  else setPhase(phase + 1);
                }}
              >
                {exercise.labels[phase]} <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          )}
          {exercise.kind === "field" && (
            <form className="tutorial-field" onSubmit={submitField} noValidate>
              <label>
                {exercise.label}
                <input
                  value={value}
                  maxLength={120}
                  placeholder={exercise.example}
                  type={step.id === "practice-email" ? "email" : "text"}
                  inputMode={
                    exercise.format === "code"
                      ? "numeric"
                      : exercise.format === "price"
                        ? "decimal"
                        : undefined
                  }
                  autoComplete="off"
                  onChange={(event) => {
                    setValue(event.target.value);
                    setAttempt(undefined);
                  }}
                />
              </label>
              <div className="tutorial-actions">
                <button className="tutorial-button" type="submit">
                  {exercise.button} <ArrowRight size={17} aria-hidden="true" />
                </button>
                <button
                  className="tutorial-button tutorial-quiet"
                  type="button"
                  onClick={() => {
                    setValue(exercise.example);
                    setAttempt(undefined);
                  }}
                >
                  {t("Use sample")}
                </button>
              </div>
            </form>
          )}
          {exercise.kind === "rating" && (
            <div className="tutorial-ratings">
              <div role="group" className="tutorial-stars" aria-label={t("Overall rating")}>
                {[1, 2, 3, 4, 5].map((score) => (
                  <button
                    type="button"
                    key={score}
                    aria-pressed={rating === score}
                    aria-label={
                      bn ? `${number(5)}-এর মধ্যে ${number(score)} দিন` : `Rate ${score} out of 5`
                    }
                    onClick={() => setRating(score)}
                    data-filled={score <= rating}
                  >
                    <Star size={23} aria-hidden="true" />
                  </button>
                ))}
              </div>
              <button
                className="tutorial-button"
                type="button"
                disabled={!rating}
                onClick={onSolve}
              >
                {t("Send practice review")}
              </button>
            </div>
          )}
          {attempt && (
            <p className="tutorial-hint" role="status">
              {"choice" in attempt && exercise.kind === "choices"
                ? (exercise.options[attempt.choice].hint ?? t("Try another action."))
                : "field" in attempt && exercise.kind === "field"
                  ? attempt.field === "code"
                    ? bn
                      ? `অনুশীলনের টেবিল কোড ব্যবহার করুন · ${exercise.example}`
                      : `Use the code for the practice table: ${exercise.example}.`
                    : t(
                        attempt.field === "price"
                          ? "Enter an amount above zero."
                          : attempt.field === "email"
                            ? "Enter an email address or use the sample."
                            : "Enter a value or use the sample.",
                      )
                  : t("Try another action.")}
            </p>
          )}
        </>
      )}
    </section>
  );
}
