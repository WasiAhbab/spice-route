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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLabel(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isModifierOption(value: unknown): value is ModifierOption {
  return (
    isRecord(value) &&
    isLabel(value.id) &&
    isLabel(value.name) &&
    typeof value.price === "number" &&
    Number.isFinite(value.price) &&
    value.price >= 0
  );
}

function isModifierGroup(value: unknown): value is ModifierGroup {
  return (
    isRecord(value) &&
    isLabel(value.id) &&
    isLabel(value.name) &&
    typeof value.min === "number" &&
    Number.isInteger(value.min) &&
    value.min >= 0 &&
    typeof value.max === "number" &&
    Number.isInteger(value.max) &&
    value.max >= Math.max(1, value.min) &&
    Array.isArray(value.options) &&
    value.max <= value.options.length &&
    value.options.every(isModifierOption)
  );
}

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
  if (isRecord(source)) {
    if (source.nodeType === "ARRAY" && source.empty === true)
      return { groups: [], unreadable: false };
    source = source.elements ?? source.groups ?? source.value ?? source;
  }
  if (!Array.isArray(source)) {
    return { groups: [], unreadable: source != null && source !== "" };
  }
  if (!source.every(isModifierGroup)) return { groups: [], unreadable: true };

  const groupIds = new Set(source.map((group) => group.id));
  const options = source.flatMap((group) => group.options);
  const optionIds = new Set(options.map((option) => option.id));
  return groupIds.size === source.length && optionIds.size === options.length
    ? { groups: source, unreadable: false }
    : { groups: [], unreadable: true };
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
