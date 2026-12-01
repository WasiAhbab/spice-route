"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, request } from "@/lib/api";

type Options<T> = {
  interval: number;
  complete?: (data: T) => boolean;
  topic?: string;
};

type Resource<T> = {
  path: string | null;
  data?: T;
  error: string;
  lastUpdated?: number;
  paused: boolean;
};

type CheckResult<T> = { data: T; error?: never } | { data?: never; error: string };
const stopped = { error: "Order updates are paused. Reconnect and try again." };

export function publishLiveUpdate(topic: string) {
  window.dispatchEvent(new CustomEvent("spice:live-update", { detail: topic }));
  if ("BroadcastChannel" in window) {
    const channel = new BroadcastChannel("spice-route-live");
    channel.postMessage(topic);
    channel.close();
  }
}

export function useLiveResource<T>(path: string | null, { interval, complete, topic }: Options<T>) {
  const [state, setState] = useState<Resource<T>>({ path, error: "", paused: false });
  const restart = useRef(() => {});
  const check = useRef<() => Promise<CheckResult<T>>>(() => Promise.resolve(stopped));
  const writeGeneration = useRef(0);
  const completeRef = useRef(complete);
  completeRef.current = complete;

  const refresh = useCallback(() => restart.current(), []);
  const checkNow = useCallback(() => check.current(), []);
  const update = useCallback(
    (change: (data: T) => T) => {
      writeGeneration.current += 1;
      setState((current) =>
        current.path === path && current.data !== undefined
          ? { ...current, data: change(current.data) }
          : current,
      );
    },
    [path],
  );

  useEffect(() => {
    setState({ path, error: "", paused: false });
    if (!path) return;

    let active = true;
    let failureCount = 0;
    let finished = false;
    let queuedRefresh = false;
    let pendingChecks: Array<(result: CheckResult<T>) => void> = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    const canPoll = () => document.visibilityState === "visible" && navigator.onLine;

    function pauseIfHidden() {
      if (canPoll()) return false;
      clearTimeout(timer);
      pendingChecks.forEach((resolve) => resolve(stopped));
      pendingChecks = [];
      setState((current) => ({ ...current, paused: true }));
      return true;
    }

    async function load() {
      if (controller || pauseIfHidden()) return;
      const generation = writeGeneration.current;
      const manual = pendingChecks;
      pendingChecks = [];
      const requestController = new AbortController();
      controller = requestController;
      const deadline = setTimeout(() => requestController.abort(), 15_000);
      let result: CheckResult<T> = stopped;
      try {
        const data = await request<T>(
          path!,
          undefined,
          "GET",
          undefined,
          {},
          requestController.signal,
        );
        if (!active || generation !== writeGeneration.current) return;
        result = { data };
        failureCount = 0;
        finished = completeRef.current?.(data) ?? false;
        setState({ path, data, error: "", lastUpdated: Date.now(), paused: !canPoll() });
      } catch (failure) {
        if (!active || generation !== writeGeneration.current) return;
        failureCount += 1;
        // Missing or unauthorized resources should wait for a deliberate retry.
        finished = failure instanceof ApiError && [401, 403, 404].includes(failure.status);
        const error = requestController.signal.aborted
          ? "Updates are taking too long. Try again."
          : !navigator.onLine
            ? stopped.error
            : failure instanceof ApiError
              ? failure.message
              : "Couldn’t connect. Try again in a moment.";
        result = { error };
        setState((current) => ({
          ...current,
          paused: !canPoll(),
          error,
        }));
      } finally {
        clearTimeout(deadline);
        manual.forEach((resolve) => resolve(result));
        controller = undefined;
        if (active && canPoll()) {
          const rerun = queuedRefresh;
          queuedRefresh = false;
          if (rerun) void load();
          else if (!finished) {
            const delay = Math.min(30_000, interval * 2 ** Math.min(4, failureCount));
            timer = setTimeout(load, delay);
          }
        }
      }
    }

    function wake(force = false) {
      if (!active || pauseIfHidden() || (finished && !force)) return;
      clearTimeout(timer);
      setState((current) => (current.paused ? { ...current, paused: false } : current));
      if (controller) {
        queuedRefresh = true;
        return;
      }
      void load();
    }

    const onWake = () => wake();
    const onLocal = (event: Event) => {
      if ((event as CustomEvent).detail === topic) wake();
    };
    const channel =
      topic && "BroadcastChannel" in window ? new BroadcastChannel("spice-route-live") : undefined;
    if (channel)
      channel.onmessage = ({ data }) => {
        if (data === topic) wake();
      };
    if (topic) window.addEventListener("spice:live-update", onLocal);
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);
    window.addEventListener("offline", onWake);
    document.addEventListener("visibilitychange", onWake);
    restart.current = () => wake(true);
    check.current = () =>
      new Promise((resolve) => {
        pendingChecks.push(resolve);
        wake(true);
      });
    void load();

    return () => {
      active = false;
      controller?.abort();
      pendingChecks.forEach((resolve) => resolve(stopped));
      clearTimeout(timer);
      channel?.close();
      window.removeEventListener("spice:live-update", onLocal);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
      window.removeEventListener("offline", onWake);
      document.removeEventListener("visibilitychange", onWake);
      restart.current = () => {};
      check.current = () => Promise.resolve(stopped);
    };
  }, [path, interval, topic]);

  const current = state.path === path ? state : undefined;
  return {
    data: current?.data,
    error: current?.error ?? "",
    lastUpdated: current?.lastUpdated,
    paused: current?.paused ?? false,
    loading: Boolean(path && !current?.error && current?.data === undefined),
    refresh,
    checkNow,
    update,
  };
}
