"use client";
import { useState } from "react";
function dhakaDate(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  return ["year", "month", "day"].map((t) => parts.find((p) => p.type === t)?.value).join("-");
}
export function useDateRange() {
  const [from, setFrom] = useState(() => dhakaDate(new Date(Date.now() - 30 * 86400000)));
  const [to, setTo] = useState(() => dhakaDate(new Date()));
  return { from, to, setFrom, setTo };
}
