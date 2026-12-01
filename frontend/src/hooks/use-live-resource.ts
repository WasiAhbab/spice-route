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
  const writeGeneration = useRef(0);
  const completeRef = useRef(complete);
  completeRef.current = complete;

  const refresh = useCallback(() => restart.current(), []);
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
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    const canPoll = () => document.visibilityState === "visible" && navigator.onLine;

    function pauseIfHidden() {
      if (canPoll()) return false;
      clearTimeout(timer);
      setState((current) => ({ ...current, paused: true }));
      return true;
    }

    async function load() {
      if (controller || pauseIfHidden()) return;
      const generation = writeGeneration.current;
      controller = new AbortController();
      try {
        const data = await request<T>(path!, undefined, "GET", undefined, {}, controller.signal);
        if (!active || generation !== writeGeneration.current) return;
        failureCount = 0;
        finished = completeRef.current?.(data) ?? false;
        setState({ path, data, error: "", lastUpdated: Date.now(), paused: !canPoll() });
      } catch (failure) {
        if (!active || generation !== writeGeneration.current) return;
        failureCount += 1;
        // Missing or unauthorized resources should wait for a deliberate retry.
        finished = failure instanceof ApiError && [401, 403, 404].includes(failure.status);
        setState((current) => ({
          ...current,
          paused: !canPoll(),
          error: failure instanceof Error ? failure.message : "Could not refresh this page.",
        }));
      } finally {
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
    void load();

    return () => {
      active = false;
      controller?.abort();
      clearTimeout(timer);
      channel?.close();
      window.removeEventListener("spice:live-update", onLocal);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
      window.removeEventListener("offline", onWake);
      document.removeEventListener("visibilitychange", onWake);
      restart.current = () => {};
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
    update,
  };
}
