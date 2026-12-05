"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { guidePage } from "../guide-routes";
import type { GuideRole } from "../lessons";

const PageCoach = dynamic(() => import("./page-coach").then((module) => module.PageCoach));

const floatingPages = new Set([
  "/register",
  "/confirm-email",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/waiter/login",
  "/admin/login",
  "/order/*",
  "/feedback/*",
  "/feedback/*/preview",
  "/feedback/order/*",
]);

export function PublicTutorialHelp() {
  const page = guidePage(usePathname());
  if (!floatingPages.has(page)) return null;
  const role: GuideRole | undefined = page.startsWith("/admin")
    ? "ADMIN"
    : page.startsWith("/waiter")
      ? "WAITER"
      : page.includes("*")
        ? "GUEST"
        : undefined;
  return <PageCoach role={role} floating />;
}
