import type { Payment } from "./types";

export function parseTransaction(value: unknown) {
  return typeof value === "string" && /^[a-f0-9]{30}$/.test(value) ? value : undefined;
}

export function paymentPath(id: string) {
  return "/dashboard/billing?transaction=" + encodeURIComponent(id);
}

export function hostedCheckoutUrl(value?: string | null) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "sandbox.sslcommerz.com" &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === "443")
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

export function paymentStatus(payment: Payment) {
  switch (payment.status) {
    case "PAID":
      return payment.channel === "LOCAL" ? "Simulated approval" : "Verified";
    case "REVIEW_REQUIRED":
      return "Needs review";
    case "FAILED":
      return "Unsuccessful";
    case "CANCELLED":
      return "Canceled";
    default:
      if (payment.channel === "LOCAL") return "Closed";
      return payment.checkout_expired ? "Link expired" : "Pending";
  }
}
