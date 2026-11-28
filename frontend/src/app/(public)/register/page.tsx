import Auth from "@/features/auth/components/auth";
import { parsePlan } from "@/features/billing/plan-catalog";

type PageProps = { searchParams: Promise<{ plan?: string | string[] }> };

export default async function Page({ searchParams }: PageProps) {
  const { plan } = await searchParams;

  return <Auth initialRegister selectedPlan={parsePlan(plan)} />;
}
