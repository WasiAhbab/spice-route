export type MenuItem = {
  id: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  dietary_tags?: string[];
  modifier_groups?: ModifierGroup[];
  allergen_note?: string;
  prep_minutes?: number;
  photo_version?: string | null;
  available?: boolean;
};

export type ModifierOption = { id: string; name: string; price: number };
export type ModifierGroup = {
  id: string;
  name: string;
  min: number;
  max: number;
  options: ModifierOption[];
};

export function readModifierGroups(value: unknown): {
  groups: ModifierGroup[];
  unreadable: boolean;
} {
  let source = value;
  if (typeof source === "string") {
    try {
      source = JSON.parse(source) as unknown;
    } catch {
      return { groups: [], unreadable: true };
    }
  }
  if (typeof source === "object" && source !== null && !Array.isArray(source)) {
    const tree = source as Record<string, unknown>;
    if (tree.nodeType === "ARRAY" && tree.empty === true) return { groups: [], unreadable: false };
    source = tree.elements ?? tree.groups ?? tree.value ?? source;
  }
  if (!Array.isArray(source)) {
    return { groups: [], unreadable: source != null && source !== "" };
  }
  const groups: ModifierGroup[] = [];
  let unreadable = false;
  for (const entry of source) {
    if (typeof entry !== "object" || entry === null || !Array.isArray(entry.options)) {
      unreadable = true;
      continue;
    }
    groups.push(entry as ModifierGroup);
  }
  return { groups, unreadable };
}

export type OrderChoice = { group: string; name: string; price: number };
export type TicketLine = {
  id?: string;
  name: string;
  quantity: number;
  price: number;
  modifiers?: OrderChoice[];
  line_note?: string;
  voided_at?: string | null;
};
export type TableCheck = {
  label: string;
  branch: string;
  restaurant: string;
  opened_at: string;
  closed_at: string | null;
  bill_requested: boolean;
  service_requested: boolean;
  total: number;
  items: TicketLine[];
};

export type Suggestion = MenuItem & { reason: string; source_item_id?: string };

export type Ticket = {
  id: string;
  order_token: string;
  public_token?: string;
  source?: "QR" | "WAITER";
  service_waiter_id?: string | null;
  waiter_name?: string | null;
  waiter_active?: boolean | null;
  status: string;
  subtotal: number;
  created_at: string;
  service_estimate_at?: string | null;
  table_label?: string | null;
  customer_note?: string;
  items: TicketLine[];
};

const currency = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const money = (amount: number) => currency.format(amount);
export const tableName = (label: string) =>
  /^table(?:\s|$)/i.test(label.trim()) ? label.trim() : `Table ${label.trim()}`;
export const statusLabel = (status: string) =>
  ({
    NEW: "New",
    ACCEPTED: "Accepted",
    PREPARING: "Preparing",
    READY: "Ready",
    SERVED: "Served",
    CANCELLED: "Canceled",
  })[status] ?? status;
