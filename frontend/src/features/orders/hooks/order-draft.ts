export type CartLine = {
  key: string;
  itemId: string;
  quantity: number;
  optionIds: string[];
  note: string;
};
export type OrderPayload = {
  items: Omit<CartLine, "key">[];
  expectedTotal: number;
  note: string;
  tableId?: string;
  visitCode?: string;
};
export type OrderIntent = { key: string; payload: OrderPayload };
type Saved = { updatedAt: number; cart: CartLine[]; pending: OrderIntent | null };
const ttl = 6 * 60 * 60 * 1000;
const empty: Saved = { updatedAt: 0, cart: [], pending: null };

export function readDraft(key?: string): Saved {
  try {
    if (!key) return empty;
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null") as Saved | null;
    if (value && Date.now() - value.updatedAt < ttl && Array.isArray(value.cart)) return value;
    sessionStorage.removeItem(key);
  } catch {
    // Private browsing and device storage failures should not block an online order.
  }
  return empty;
}

export function saveDraft(key: string | undefined, cart: CartLine[], pending: OrderIntent | null) {
  if (!key) return;
  try {
    if (cart.length || pending)
      sessionStorage.setItem(key, JSON.stringify({ updatedAt: Date.now(), cart, pending }));
    else sessionStorage.removeItem(key);
  } catch {
    // The active page can still retry using the in-memory reference.
  }
}

export function newOrderKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
