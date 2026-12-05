"use client";

import { useEffect } from "react";
import { ApiError, request } from "@/lib/api";
import {
  bindQuestAccount,
  clearBrowserGuide,
  getQuestAccount,
  mergeSavedQuest,
  readAccountQuest,
  subscribeQuest,
  type SavedQuest,
} from "../progress";

const path = "/auth/tutorial-progress";

export function useQuestSync(accountId?: string) {
  useEffect(() => {
    if (!accountId) return;
    const id = accountId;
    const release = bindQuestAccount(id);
    const abort = new AbortController();
    let timer: number | undefined;
    let busy = false;

    async function sync() {
      if (busy || abort.signal.aborted || document.visibilityState === "hidden") return;
      busy = true;
      let savedUpdate = false;
      try {
        let local = readAccountQuest(id);
        if (local.generation === null) {
          const saved = await request<SavedQuest>(
            path,
            undefined,
            "GET",
            undefined,
            {},
            abort.signal,
          );
          if (abort.signal.aborted) return;
          mergeSavedQuest(id, saved);
          local = readAccountQuest(id);
        }
        if (local.pending.length || local.pendingLesson) {
          const change = {
            generation: local.generation,
            completed: local.pending,
            lesson: local.pendingLesson,
          };
          const saved = await request<SavedQuest>(
            path,
            undefined,
            "PATCH",
            change,
            {},
            abort.signal,
          );
          if (!abort.signal.aborted) {
            mergeSavedQuest(id, saved, change);
            savedUpdate = true;
          }
        }
      } catch (failure) {
        if (failure instanceof ApiError && failure.status === 409 && !abort.signal.aborted) {
          try {
            const saved = await request<SavedQuest>(
              path,
              undefined,
              "GET",
              undefined,
              {},
              abort.signal,
            );
            if (!abort.signal.aborted) mergeSavedQuest(id, saved);
          } catch {
            /* A later interaction retries from the device checkpoint. */
          }
        }
      } finally {
        busy = false;
        if (savedUpdate) {
          const latest = readAccountQuest(id);
          if (latest.pending.length || latest.pendingLesson) schedule();
        }
      }
    }

    function schedule() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void sync(), 450);
    }

    async function refresh() {
      if (busy || document.visibilityState === "hidden" || abort.signal.aborted) return;
      busy = true;
      try {
        const saved = await request<SavedQuest>(
          path,
          undefined,
          "GET",
          undefined,
          {},
          abort.signal,
        );
        if (!abort.signal.aborted) mergeSavedQuest(id, saved);
      } catch {
        /* A connection failure leaves the saved device checkpoint available. */
      } finally {
        busy = false;
        if (!abort.signal.aborted) schedule();
      }
    }

    const stop = subscribeQuest(schedule);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    void refresh();
    return () => {
      stop();
      abort.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      release();
    };
  }, [accountId]);
}

export async function resetLiveQuest() {
  const id = getQuestAccount();
  if (!id) {
    clearBrowserGuide();
    return;
  }
  const saved = await request<SavedQuest>(path + "/reset", undefined, "POST");
  mergeSavedQuest(id, saved);
}
