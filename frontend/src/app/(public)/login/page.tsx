import Auth from "@/features/auth/components/auth";
import { parsePlan } from "@/features/billing/plan-catalog";

import { parseTransaction } from "@/features/billing/checkout";

type PageProps = {
  searchParams: Promise<{ plan?: string | string[]; transaction?: string | string[] }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { plan, transaction } = await searchParams;

  return <Auth selectedPlan={parsePlan(plan)} paymentReference={parseTransaction(transaction)} />;
}
