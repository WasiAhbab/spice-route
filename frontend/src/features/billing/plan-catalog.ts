export type PlanName = "FREE" | "PRO" | "ENTERPRISE";

export const plans = [
  {
    id: "FREE",
    name: "Free",
    price: 0,
    restaurants: 2,
    branchesPerRestaurant: 1,
    tablesPerWorkspace: 5,
    ai: 5,
    description: "Start listening to your guests.",
  },
  {
    id: "PRO",
    name: "Pro",
    price: 1490,
    restaurants: 5,
    branchesPerRestaurant: 3,
    tablesPerWorkspace: 20,
    ai: 60,
    description: "Grow across more locations.",
  },
  {
    id: "ENTERPRISE",
    name: "Enterprise",
    price: 4990,
    restaurants: 20,
    branchesPerRestaurant: 10,
    tablesPerWorkspace: 50,
    ai: 300,
    description: "Capacity for larger restaurant chains.",
  },
] as const;

export type Plan = (typeof plans)[number];

export function parsePlan(value: unknown): PlanName | undefined {
  return plans.find((plan) => plan.id === value)?.id;
}

export function planRank(plan: PlanName): number {
  return plans.findIndex((entry) => entry.id === plan);
}

// Only known plan IDs are carried through authentication; no arbitrary redirect URLs.
export function planPath(path: "/login" | "/register" | "/dashboard/billing", plan?: PlanName) {
  return plan ? `${path}?plan=${plan}` : path;
}

export function planBenefits(plan: Plan): string[] {
  return [
    `${plan.ai} new AI reports per month`,
    "Unlimited guest feedback (fair use)",
    "Saved AI reports",
    "QR preview, download & print",
    "Review management",
    ...(plan.id === "FREE" ? [] : ["Priority complaint inbox"]),
  ];
}

export const formatPrice = (value: number) => new Intl.NumberFormat("en-BD").format(value);
