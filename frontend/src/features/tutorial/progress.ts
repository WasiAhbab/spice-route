import { useMemo, useSyncExternalStore } from "react";
import type { GuideRole } from "./lessons";

const key = "spice-route:quest:v2";
const previousKey = "spice-route:tutorial:v1";
const event = "spice-route:tutorial-change";
type Kind = "guided" | "verified" | "skipped";

export type QuestPreferences = {
  enabled: boolean;
  mascots: boolean;
  sound: boolean;
  language: "en" | "bn";
  panelSize: "compact" | "standard" | "expanded";
  panelSide: "left" | "right";
  track: GuideRole;
  nickname: string;
  introSeen: boolean;
};
export type SavedQuest = { generation: number; completed: string[]; lesson: string | null };
type AccountQuest = {
  generation: number | null;
  completed: string[];
  lesson: string | null;
  pending: string[];
  pendingLesson: string | null;
};
type GuideState = "open" | "closed" | "skipped";

type DeviceQuest = QuestPreferences & {
  practice: string[];
  position: { mission: string; step: number } | null;
  resume: string | null;
  completed: string[];
  guides: Record<string, GuideState>;
};

const initial: DeviceQuest = {
  enabled: false,
  mascots: true,
  sound: false,
  language: "en",
  panelSize: "standard",
  panelSide: "right",
  track: "OWNER",
  nickname: "",
  introSeen: false,
  practice: [],
  position: null,
  resume: null,
  completed: [],
  guides: {},
};
const emptyAccount: AccountQuest = {
  generation: null,
  completed: [],
  lesson: null,
  pending: [],
  pendingLesson: null,
};
const serverSnapshot = JSON.stringify(["", "", ""]);
const memory = new Map<string, string>();
let account = "";
const roles: GuideRole[] = ["OWNER", "MANAGER", "WAITER", "ADMIN", "GUEST"];

function raw(storageKey: string) {
  if (typeof window === "undefined") return "";
  if (memory.has(storageKey)) return memory.get(storageKey) ?? "";
  try {
    return window.localStorage.getItem(storageKey) ?? "";
  } catch {
    return "";
  }
}

function write(storageKey: string, value: unknown) {
  if (typeof window === "undefined") return;
  const text = JSON.stringify(value);
  if (raw(storageKey) === text) return;
  try {
    window.localStorage.setItem(storageKey, text);
    memory.delete(storageKey);
  } catch {
    memory.set(storageKey, text);
  }
  window.dispatchEvent(new Event(event));
}

function list(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === "string"))]
    : [];
}

function decodeDevice(text: string): DeviceQuest {
  try {
    const state = JSON.parse(text);
    const position = state.position;
    return {
      enabled: state.enabled === true,
      mascots: state.mascots !== false,
      sound: state.sound === true,
      language: state.language === "bn" ? "bn" : "en",
      panelSize:
        state.panelSize === "compact" || state.panelSize === "expanded"
          ? state.panelSize
          : "standard",
      panelSide: state.panelSide === "left" ? "left" : "right",
      track: roles.includes(state.track) ? state.track : "OWNER",
      nickname: typeof state.nickname === "string" ? state.nickname.slice(0, 32) : "",
      introSeen: state.introSeen === true,
      practice: list(state.practice),
      guides: state.guides && typeof state.guides === "object" ? state.guides : {},
      resume: typeof state.resume === "string" ? state.resume : null,
      position:
        position &&
        typeof position.mission === "string" &&
        Number.isSafeInteger(position.step) &&
        position.step >= 0
          ? position
          : null,
      completed: [
        ...new Set([
          ...list(state.completed),
          ...list(state.guided).map((id) => "guided:" + id),
          ...list(state.verified).map((id) => "verified:" + id),
        ]),
      ],
    };
  } catch {
    return initial;
  }
}

function decodeAccount(text: string): AccountQuest {
  try {
    const saved = JSON.parse(text);
    return {
      generation: Number.isSafeInteger(saved.generation) ? saved.generation : null,
      completed: list(saved.completed),
      pending: list(saved.pending),
      lesson: typeof saved.lesson === "string" ? saved.lesson : null,
      pendingLesson: typeof saved.pendingLesson === "string" ? saved.pendingLesson : null,
    };
  } catch {
    return emptyAccount;
  }
}

function deviceRaw() {
  return raw(key) || raw(previousKey);
}
function readDevice() {
  return decodeDevice(deviceRaw());
}
function accountKey(id: string) {
  return key + ":account:" + id;
}
export function getQuestAccount() {
  return account;
}
export function readAccountQuest(id: string) {
  return decodeAccount(raw(accountKey(id)));
}

function getSnapshot() {
  return JSON.stringify([deviceRaw(), account, account ? raw(accountKey(account)) : ""]);
}
export function subscribeQuest(listener: () => void) {
  function storage(change: StorageEvent) {
    if (change.key === null || change.key.startsWith(key)) listener();
  }
  window.addEventListener(event, listener);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(event, listener);
    window.removeEventListener("storage", storage);
  };
}

export function useTutorialProgress() {
  const snapshot = useSyncExternalStore(subscribeQuest, getSnapshot, () => serverSnapshot);
  return useMemo(() => {
    const [deviceData, id, accountData] = JSON.parse(snapshot) as [string, string, string];
    const device = decodeDevice(deviceData);
    const saved = decodeAccount(accountData);
    const completed = id ? saved.completed : device.completed;
    const steps = (kind: Kind) =>
      completed
        .filter((token) => token.startsWith(kind + ":"))
        .map((token) => token.slice(kind.length + 1));
    return {
      ...device,
      accountId: id,
      enabled: id ? device.guides[id] === "open" : device.enabled,
      guided: steps("guided"),
      verified: steps("verified"),
      skipped: steps("skipped"),
      liveLesson: id ? saved.lesson : device.resume,
    };
  }, [snapshot]);
}

export function bindQuestAccount(id: string) {
  account = id;
  window.dispatchEvent(new Event(event));
  return () => {
    if (account !== id) return;
    account = "";
    window.dispatchEvent(new Event(event));
  };
}

export function mergeSavedQuest(
  id: string,
  saved: SavedQuest,
  submitted?: { lesson: string | null },
) {
  const local = readAccountQuest(id);
  if (local.generation !== null && saved.generation < local.generation) return;
  const sameGeneration = local.generation === null || local.generation === saved.generation;
  const pending = sameGeneration
    ? local.pending.filter((item) => !saved.completed.includes(item))
    : [];
  const pendingLesson =
    sameGeneration && local.pendingLesson !== submitted?.lesson ? local.pendingLesson : null;
  write(accountKey(id), {
    generation: saved.generation,
    completed: [...new Set([...saved.completed, ...pending])],
    pending,
    lesson: pendingLesson ?? saved.lesson,
    pendingLesson,
  });
}

export function setQuestPreferences(preferences: Partial<QuestPreferences>) {
  write(key, { ...readDevice(), ...preferences });
}

export function setGuideState(id: string, mode: GuideState) {
  const device = readDevice();
  write(key, { ...device, guides: { ...device.guides, [id]: mode } });
}

export function setGuideEnabled(enabled: boolean) {
  if (account) setGuideState(account, enabled ? "open" : "skipped");
  else setQuestPreferences({ enabled });
}

export function savePracticePosition(mission: string, step: number) {
  write(key, { ...readDevice(), position: { mission, step } });
}

export function selectLiveLesson(id: string) {
  if (!account) {
    write(key, { ...readDevice(), resume: id });
    return;
  }
  const saved = readAccountQuest(account);
  if (saved.lesson !== id) write(accountKey(account), { ...saved, lesson: id, pendingLesson: id });
}

export function completeTutorialStep(kind: Kind | "practice", id: string) {
  const device = readDevice();
  if (kind === "practice") {
    if (!device.practice.includes(id))
      write(key, { ...device, practice: [...device.practice, id] });
    return;
  }
  const token = kind + ":" + id;
  if (!account) {
    if (!device.completed.includes(token))
      write(key, { ...device, completed: [...device.completed, token] });
    return;
  }
  const saved = readAccountQuest(account);
  if (!saved.completed.includes(token))
    write(accountKey(account), {
      ...saved,
      completed: [...saved.completed, token],
      pending: [...saved.pending, token],
    });
}

export function clearPractice() {
  write(key, { ...readDevice(), practice: [], position: null });
}

export function clearBrowserGuide() {
  write(key, { ...readDevice(), completed: [], resume: null });
}

export function isGuideEnabled() {
  const device = readDevice();
  return account ? device.guides[account] === "open" : device.enabled;
}

export function recordGuideAction(id: string) {
  if (typeof window === "undefined") return;
  const device = readDevice();
  // Dismissing the panel must never reopen it, even when an action completes later.
  if (account ? ["open", "closed"].includes(device.guides[account]) : device.enabled) {
    completeTutorialStep("verified", id);
    window.dispatchEvent(new CustomEvent("spice-route:quest-success", { detail: id }));
  }
}
