import { BillingWorkspace } from "@/features/billing/components/billing-workspace";
import { parsePlan } from "@/features/billing/plan-catalog";

type PageProps = {
  searchParams: Promise<{ plan?: string | string[]; transaction?: string | string[] }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { plan, transaction } = await searchParams;

  return (
    <BillingWorkspace
      initialPlan={parsePlan(plan)}
      transaction={
        typeof transaction === "string" && /^[a-f0-9]{30}$/.test(transaction)
          ? transaction
          : undefined
      }
    />
  );
}
