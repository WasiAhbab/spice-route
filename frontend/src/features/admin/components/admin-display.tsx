import type { ReactNode } from "react";

const number = new Intl.NumberFormat("en-BD");
const money = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const adminNumber = (value: number) => number.format(value);
export const adminMoney = (value: number) => money.format(value);

const labels: Readonly<Record<string, string>> = {
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
  PAID: "Paid",
  PENDING: "Pending",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
  REVIEW_REQUIRED: "Needs review",
  SENT: "Sent",
  SUPERSEDED: "Superseded",
  FREE: "Free",
  PRO: "Pro",
  ENTERPRISE: "Enterprise",
  GRACE: "In grace",
  EXPIRED: "Expired",
  TOGGLE_ACCESS: "Access changed",
  RENAME: "Name edited",
  VERIFY_PAYMENT: "Payment verified",
  user: "Account",
  restaurant: "Restaurant",
  payment: "Payment",
};

export const adminLabel = (value: string) => labels[value] ?? value.replaceAll("_", " ");
export type AdminTone = "green" | "amber" | "red" | "neutral" | "blue";

const tones: Readonly<Record<string, AdminTone>> = {
  ACTIVE: "green",
  PAID: "green",
  SENT: "green",
  PRO: "green",
  GRACE: "amber",
  REVIEW_REQUIRED: "amber",
  PENDING: "amber",
  SUSPENDED: "red",
  FAILED: "red",
  EXPIRED: "red",
  ENTERPRISE: "blue",
};

export function AdminBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: AdminTone;
}) {
  return (
    <span className="admin-badge" data-tone={tone}>
      {children}
    </span>
  );
}

export function AdminStatus({ value }: { value: string }) {
  return <AdminBadge tone={tones[value]}>{adminLabel(value)}</AdminBadge>;
}
