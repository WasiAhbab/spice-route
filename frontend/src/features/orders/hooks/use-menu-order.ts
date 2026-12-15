"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, request } from "@/lib/api";
import { publishLiveUpdate, useLiveResource } from "@/hooks/use-live-resource";
import { readModifierGroups, type MenuItem, type Suggestion } from "../order-model";
import { newOrderKey, readDraft, saveDraft, type CartLine, type OrderIntent } from "./order-draft";

type Routes = {
  menu: string;
  submit: string;
  suggestions: string;
  event: string;
  topic?: string;
  draftKey?: string;
};
type Result = { order_token: string; public_token: string };
const emptyMenu: MenuItem[] = [];

export function useMenuOrder(routes: Routes) {
  const menu = useLiveResource<MenuItem[]>(routes.menu, {
    interval: 8_000,
    topic: "menu-availability",
  });
  const items = menu.data ?? emptyMenu;
  const catalog = useMemo(
    () => new Map(items.filter((item) => item.available !== false).map((item) => [item.id, item])),
    [items],
  );
  const [cart, setCart] = useState<CartLine[]>([]);
  const [pending, setPending] = useState<OrderIntent | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [dietary, setDietary] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const submitting = useRef(false);
  const reported = useRef(new Set<string>());

  useEffect(() => {
    const draft = readDraft(routes.draftKey);
    setCart(draft.cart);
    setPending(draft.pending);
    setDraftReady(true);
  }, [routes.draftKey]);

  useEffect(() => {
    if (draftReady) saveDraft(routes.draftKey, cart, pending);
  }, [cart, draftReady, pending, routes.draftKey]);

  const amounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const line of cart) counts[line.itemId] = (counts[line.itemId] ?? 0) + line.quantity;
    return counts;
  }, [cart]);

  const selected = Object.keys(amounts)
    .filter((id) => catalog.has(id))
    .sort();
  const suggestionsQuery = new URLSearchParams([
    ...selected.map((id): [string, string] => ["items", id]),
    ...dietary.map((tag): [string, string] => ["dietary", tag]),
  ]).toString();
  const seed = selected[0];
  const availabilityKey = useMemo(() => [...catalog.keys()].sort().join(","), [catalog]);
  const report = useCallback(
    (itemId: string, companionItemId: string, accepted: boolean) => {
      const key = `${itemId}:${companionItemId}:${accepted}`;
      if (reported.current.has(key)) return;
      reported.current.add(key);
      void request(routes.event, undefined, "POST", { itemId, companionItemId, accepted }).catch(
        () => {
          reported.current.delete(key);
        },
      );
    },
    [routes.event],
  );

  useEffect(() => {
    let active = true;
    setSuggestions([]);
    if (!seed) return;
    request<{ suggestions: Suggestion[] }>(`${routes.suggestions}?${suggestionsQuery}`)
      .then(({ suggestions: data }) => {
        if (!active) return;
        setSuggestions(data);
        data.forEach((item) => report(item.source_item_id ?? seed, item.id, false));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [routes.suggestions, report, seed, suggestionsQuery, availabilityKey]);

  function revise(line: CartLine, delta: number) {
    if (!draftReady || pending || submitting.current) return;
    if (delta > 0 && !catalog.has(line.itemId)) return;
    setCart((current) => {
      const old = current.find((entry) => entry.key === line.key);
      const total = current.reduce(
        (count, entry) => count + (entry.itemId === line.itemId ? entry.quantity : 0),
        0,
      );
      if (delta > 0 && (total >= 50 || (!old && current.length >= 40))) return current;
      const quantity = (old?.quantity ?? 0) + delta;
      if (quantity <= 0) return current.filter((entry) => entry.key !== line.key);
      return old
        ? current.map((entry) => (entry.key === line.key ? { ...entry, quantity } : entry))
        : [...current, { ...line, quantity }];
    });
  }

  function add(item: MenuItem, optionIds: string[], note: string, suggestionSource?: string) {
    const ids = [...optionIds].sort();
    revise(
      {
        key: JSON.stringify([item.id, ids, note]),
        itemId: item.id,
        quantity: 0,
        optionIds: ids,
        note,
      },
      1,
    );
    if (suggestionSource && selected.includes(suggestionSource))
      report(suggestionSource, item.id, true);
  }

  function changeQuantity(itemId: string, delta: number) {
    revise(
      { key: JSON.stringify([itemId, [], ""]), itemId, quantity: 0, optionIds: [], note: "" },
      delta,
    );
  }

  const lines = cart.flatMap((line) => {
    const item = catalog.get(line.itemId);
    if (!item) return [];
    const choices = readModifierGroups(item.modifier_groups);
    if (choices.unreadable) return [];
    const groups = choices.groups;
    const selectedOptions = groups.flatMap((group) =>
      group.options.filter((option) => line.optionIds.includes(option.id)),
    );
    if (
      selectedOptions.length !== line.optionIds.length ||
      groups.some((group) => {
        const count = group.options.filter((option) => line.optionIds.includes(option.id)).length;
        return count < group.min || count > group.max;
      })
    )
      return [];
    return [
      {
        ...line,
        item,
        options: selectedOptions,
        unitPrice: item.price + selectedOptions.reduce((sum, option) => sum + option.price, 0),
      },
    ];
  });
  const total = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const unavailableCount =
    menu.data && draftReady ? cart.reduce((sum, line) => sum + line.quantity, 0) - count : 0;

  function clearUnavailable() {
    if (pending || submitting.current) return;
    const ready = new Set(lines.map((line) => line.key));
    setCart((current) => current.filter((line) => ready.has(line.key)));
  }

  async function send(intent: OrderIntent, retrying: boolean) {
    if (submitting.current) throw new Error("This order is already sending.");
    if (!navigator.onLine)
      throw new Error("You’re offline. Your order is still here. Try again when connected.");
    submitting.current = true;
    setPending(intent);
    // Persist before the request so a refresh after a dropped response reuses the same key.
    saveDraft(routes.draftKey, cart, intent);
    try {
      const result = await request<Result>(routes.submit, undefined, "POST", intent.payload, {
        "Idempotency-Key": intent.key,
      });
      saveDraft(routes.draftKey, [], null);
      setCart([]);
      setPending(null);
      reported.current.clear();
      if (routes.topic) publishLiveUpdate(routes.topic);
      return { ...result, visitKey: intent.payload.visitCode };
    } catch (failure) {
      if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500) {
        if (failure.status === 409) menu.refresh();
        if (!retrying || failure.status === 410) {
          saveDraft(routes.draftKey, cart, null);
          setPending(null);
        }
        throw failure;
      }
      throw new Error(
        "The kitchen may have received this order. Check its submission before sending another.",
      );
    } finally {
      submitting.current = false;
    }
  }

  async function place(note: string, tableId?: string, visitCode?: string) {
    if (pending) throw new Error("Check the previous submission before sending another order.");
    if (unavailableCount)
      throw new Error("Remove unavailable selections before sending this order.");
    if (!lines.length) throw new Error("Add an available item to place an order.");
    return send(
      {
        key: newOrderKey(),
        payload: {
          items: lines.map(({ itemId, quantity, optionIds, note }) => ({
            itemId,
            quantity,
            optionIds,
            note,
          })),
          expectedTotal: Number(total.toFixed(2)),
          note,
          tableId,
          visitCode,
        },
      },
      false,
    );
  }

  function retryOrder() {
    if (!pending) throw new Error("There is no pending submission.");
    return send(pending, true);
  }

  return {
    items,
    amounts,
    lines,
    total,
    count,
    dietary,
    setDietary,
    suggestions: suggestions.flatMap((suggestion) => {
      const sourceId = suggestion.source_item_id ?? seed;
      const item = catalog.get(suggestion.id);
      return item && sourceId && selected.includes(sourceId) && !amounts[item.id]
        ? [{ ...suggestion, ...item, source_item_id: sourceId }]
        : [];
    }),
    loading: menu.loading || !draftReady,
    menuError: menu.error,
    unavailableCount,
    clearUnavailable,
    changeQuantity,
    changeLine: revise,
    add,
    place,
    retryOrder,
    pending: pending !== null,
    retry: menu.refresh,
  };
}

export type MenuOrder = ReturnType<typeof useMenuOrder>;
