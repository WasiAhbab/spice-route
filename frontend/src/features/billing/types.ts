import type { PlanName } from "./plan-catalog";

export type Subscription = {
  plan: PlanName;
  price: number;
  restaurantLimit: number;
  branchLimit: number;
  tableLimit: number;
  aiLimit: number;
  aiUsed: number;
  restaurantsUsed: number;
  expiresAt: string;
  resetDate: string;
  renewalAvailable: boolean;
  renewalOpensAt: string;
  daysRemaining: number;
  lifecycle: "FREE" | "ACTIVE" | "GRACE" | "EXPIRED";
  graceEndsAt: string;
  lockedRestaurants: number;
  lockedBranches: number;
  lockedTables: number;
};

export type Payment = {
  id: string;
  plan: PlanName;
  amount: number;
  status: string;
  created_at: string;
  paid_at: string | null;
};

export type Billing = {
  sandbox: boolean;
  configured: boolean;
  transactions: Payment[];
};

export function formatSubscriptionDate(value: string) {
  return new Date(value).toLocaleString("en-BD", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
  });
}
