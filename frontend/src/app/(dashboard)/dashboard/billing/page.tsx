import { BillingWorkspace } from "@/features/billing/components/billing-workspace";
import { parsePlan } from "@/features/billing/plan-catalog";

type PageProps = { searchParams: Promise<{ plan?: string | string[] }> };

export default async function Page({ searchParams }: PageProps) {
  const { plan } = await searchParams;

  return <BillingWorkspace initialPlan={parsePlan(plan)} />;
}
