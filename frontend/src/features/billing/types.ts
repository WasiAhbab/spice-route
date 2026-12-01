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
  branchCapacity?: number;
  branchesUsed?: number;
  tablesUsed?: number;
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

type PaymentChannel = "LOCAL" | "SSLCOMMERZ";

export type Payment = {
  id: string;
  plan: PlanName;
  amount: number;
  status: string;
  created_at: string;
  paid_at: string | null;
  channel?: PaymentChannel;
  resumable?: boolean;
  checkout_expired?: boolean;
  checkout_url?: string | null;
};

export type Billing = {
  sandbox: boolean;
  configured: boolean;
  mode?: PaymentChannel | "UNAVAILABLE";
  transactions: Payment[];
};

export function formatSubscriptionDate(value: string) {
  return new Date(value).toLocaleString("en-BD", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
  });
}
