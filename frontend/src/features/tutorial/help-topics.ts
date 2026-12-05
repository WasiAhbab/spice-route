import type { GuideRole, Lesson } from "./lessons";
import { lessons } from "./lessons";
import { questsFor } from "./quest-map";

export function guideLibrary(role?: GuideRole): readonly Lesson[] {
  if (!role) return lessons;
  const ids = new Set(questsFor(role).flatMap((mission) => mission.lessons));
  if (role === "MANAGER") ["login", "recovery", "reset"].forEach((id) => ids.add(id));
  if (role === "ADMIN")
    ["admin-login", "admin", "admin-settings", "admin-payments"].forEach((id) => ids.add(id));
  return lessons.filter(
    (lesson) => ids.has(lesson.id) && (!lesson.roles || lesson.roles.includes(role)),
  );
}

const vocabulary = [
  ["order", "অর্ডার", "ordar"],
  ["ticket", "টিকিট"],
  ["waiter", "ওয়েটার", "ওয়েটার"],
  ["branch", "শাখা", "shakha", "location"],
  ["menu", "মেনু", "khawar", "khabar", "খাবার"],
  ["visit", "ভিজিট"],
  ["table", "টেবিল"],
  ["code", "কোড"],
  ["qr", "কিউআর"],
  ["feedback", "ফিডব্যাক", "রিভিউ", "review", "motamot", "মতামত"],
  ["rating", "রেটিং"],
  ["password", "পাসওয়ার্ড", "পাসওয়ার্ড", "pass", "pasword"],
  ["sign", "লগইন", "লগিন", "login", "signin"],
  ["signup", "সাইনআপ", "রেজিস্টার", "register"],
  ["email", "ইমেইল", "mail"],
  ["bill", "বিল", "hishab", "হিসাব"],
  ["backup", "ব্যাকআপ"],
  ["insights", "এআই", "ai"],
  ["report", "রিপোর্ট"],
  ["kitchen", "রান্নাঘর"],
  ["stock", "স্টক", "available"],
  ["manager", "ম্যানেজার"],
  ["subscription", "সাবস্ক্রিপশন", "plan", "প্ল্যান"],
  ["history", "হিস্টরি", "পুরোনো"],
  ["payment", "পেমেন্ট"],
  ["print", "প্রিন্ট"],
  ["server", "সার্ভার"],
] as const;
const aliases = new Map<string, string>();
for (const [term, ...translations] of vocabulary)
  for (const translation of translations) aliases.set(translation.normalize("NFC"), term);

export function normalizeHelpQuestion(value: string) {
  return value
    .toLowerCase()
    .normalize("NFC")
    .replace(/[\p{L}\p{M}\p{N}]+/gu, (term) => aliases.get(term) ?? term);
}

export const helpTopics = [
  {
    title: "Where is the waiter’s order?",
    keywords: "waiter kitchen confirmed missing order ticket branch accepted queue ashena",
    roles: ["OWNER", "MANAGER", "WAITER"],
    text: "Guests’ QR orders start under Incoming. Kitchen must accept the ticket before it appears in the branch’s Service queue. Pick the same branch in both workspaces. Claim an available ticket or ask a manager to check the assignment.",
  },
  {
    title: "My table code does not work",
    keywords: "visit table code expired out invalid guest waiter wrong qr kaj kore na",
    roles: ["OWNER", "MANAGER", "WAITER", "GUEST"],
    text: "Each visit has a six-digit code. Ask staff for the current code from the table floor. If a visit was closed, open a new one. A regenerated QR also needs a new printed copy.",
  },
  {
    title: "Confirmation or recovery email is missing",
    keywords: "email password sign confirm account signup reset login spam inbox ashe na",
    roles: ["OWNER", "MANAGER"],
    text: "Check that the address and the page are correct, then check spam. An existing account uses Sign in or Forgot password. Confirmation links expire after 24 hours and reset links after 30 minutes.",
  },
  {
    title: "An action is disabled or the list is empty",
    keywords:
      "empty unavailable blocked permission access no branch account wait missing list disabled",
    roles: ["OWNER", "MANAGER", "WAITER", "ADMIN"],
    text: "Check the selected restaurant, branch, and filters. Your sign-in role and branch assignments affect available actions. For workspace limits, an owner can check Subscription. A waiter can ask their owner to verify the branch assignment.",
  },
  {
    title: "The connection dropped during an action",
    keywords: "offline internet connection network error order reload check submission",
    roles: ["OWNER", "MANAGER", "WAITER", "ADMIN", "GUEST"],
    text: "Reconnect and refresh the relevant view. Before retrying a guest order, use Check submission to look for the receipt associated with the original request. The guide waits for confirmation from Spice Route.",
  },
  {
    title: "A plan limit or grace period is active",
    keywords: "subscription limit upgrade trial grace lock archive backup capacity plan payment",
    roles: ["OWNER"],
    text: "Open Subscription to see used and available allowances, payment activity, and locked resources. Download a private workspace backup if needed. Always check the current plan before adding a resource or creating a report.",
  },
] as const;

export const glossary = [
  {
    term: "Branch",
    meaning: "A restaurant location with its own tables, assignments, stock, and service activity.",
  },
  {
    term: "Table visit",
    meaning:
      "One seating at a table. Its temporary six-digit code groups tickets into a shared check.",
  },
  { term: "Ticket", meaning: "One order and its item, price, choice, and status history." },
  {
    term: "Shared check",
    meaning: "The total for a visit’s tickets. Guests settle it at the restaurant.",
  },
  {
    term: "Waiter attribution",
    meaning:
      "Delivery credit and optional waiter feedback follow the recorded person who serves the ticket.",
  },
  {
    term: "Plan allowance",
    meaning: "How many restaurants, branches, tables, or new AI reports the workspace can use.",
  },
] as const;

const commonBanglaWords = new Set([
  "কী",
  "কি",
  "আমি",
  "করি",
  "কীভাবে",
  "কিভাবে",
  "কোথায়",
  "করব",
  "করতে",
  "যায়",
  "জন্য",
  "পারি",
  "হবে",
  "করে",
  "কেন",
]);

export function banglaSearchTerms(value: string) {
  return (value.normalize("NFC").match(/[\u0980-\u09ff\u200c\u200d]+/gu) ?? [])
    .filter((word) => word.length >= 3 && !commonBanglaWords.has(word))
    .map((word) => word.replace(/(?:গুলোতে|গুলো|টির|দের|য়ের|তে|ের|কে|রা)$/u, ""));
}

export function matchBanglaCopy(terms: string[], strings: readonly string[]) {
  if (!terms.length) return false;
  const copy = strings.join(" ").normalize("NFC");
  return terms.filter((term) => copy.includes(term)).length >= Math.min(2, terms.length);
}
