import type { Metadata } from "next";
import { DemoWorkspace } from "@/features/billing/components/demo-workspace";
import { parsePlan } from "@/features/billing/plan-catalog";

export const metadata: Metadata = {
  title: "Plan demo workspace | Spice Route",
  description: "Explore sample restaurant operations with a Spice Route plan demo.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  const selected = parsePlan(plan) === "ENTERPRISE" ? "ENTERPRISE" : "PRO";
  return <DemoWorkspace key={selected} plan={selected} />;
}
