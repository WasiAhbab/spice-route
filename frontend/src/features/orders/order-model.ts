export type MenuItem = {
  id: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  dietary_tags?: string[];
};

export type Suggestion = MenuItem & { reason: string };

export type Ticket = {
  id: string;
  order_token: string;
  status: string;
  subtotal: number;
  created_at: string;
  table_label?: string | null;
  customer_note?: string;
  items: { name: string; quantity: number; price: number }[];
};

const currency = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const money = (amount: number) => currency.format(amount);
export const statusLabel = (status: string) =>
  ({
    NEW: "New",
    ACCEPTED: "Accepted",
    PREPARING: "Preparing",
    READY: "Ready",
    SERVED: "Served",
    CANCELLED: "Canceled",
  })[status] ?? status;
