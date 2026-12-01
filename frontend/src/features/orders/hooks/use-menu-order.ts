"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, request } from "@/lib/api";
import { publishLiveUpdate, useLiveResource } from "@/hooks/use-live-resource";
import type { MenuItem, Suggestion } from "../order-model";

type Routes = { menu: string; submit: string; suggestions: string; event: string; topic?: string };
type Result = { order_token: string; public_token: string };
const emptyMenu: MenuItem[] = [];

export function useMenuOrder(routes: Routes) {
  const menu = useLiveResource<MenuItem[]>(routes.menu, {
    interval: 8_000,
    topic: "menu-availability",
  });
  const items = menu.data ?? emptyMenu;
  const available = useMemo(() => new Set(items.map((item) => item.id)), [items]);
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [dietary, setDietary] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const intent = useRef<{ payload: string; key: string } | null>(null);
  const submitting = useRef(false);
  const reported = useRef(new Set<string>());
  const selected = useMemo(
    () =>
      Object.keys(amounts)
        .filter((id) => amounts[id] > 0 && available.has(id))
        .sort(),
    [amounts, available],
  );
  const suggestionsQuery = new URLSearchParams([
    ...selected.map((id): [string, string] => ["items", id]),
    ...dietary.map((tag): [string, string] => ["dietary", tag]),
  ]).toString();
  const seed = selected[0];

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
        data.forEach((item) => report(seed, item.id, false));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // Quantity changes do not refresh suggestions when the selected items stay the same.
  }, [routes.suggestions, report, seed, suggestionsQuery]);

  function changeQuantity(id: string, delta: number) {
    setAmounts((current) => {
      const quantity = Math.max(0, Math.min(50, (current[id] ?? 0) + delta));
      if (quantity && !current[id] && Object.values(current).filter(Boolean).length >= 40)
        return current;
      return { ...current, [id]: quantity };
    });
  }

  const lines = items
    .filter((item) => amounts[item.id] > 0)
    .map((item) => ({ item, quantity: amounts[item.id] }));
  const total = lines.reduce((sum, line) => sum + line.item.price * line.quantity, 0);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const unavailableCount = menu.data
    ? Object.entries(amounts).reduce(
        (sum, [id, quantity]) => sum + (available.has(id) ? 0 : quantity),
        0,
      )
    : 0;

  function clearUnavailable() {
    setAmounts((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => available.has(id))),
    );
  }

  async function place(note: string, tableId?: string) {
    if (unavailableCount)
      throw new Error("Remove the unavailable items before sending this order.");
    if (submitting.current || !lines.length)
      throw new Error("Add an available item to place an order.");
    submitting.current = true;
    const payload = {
      items: lines.map(({ item, quantity }) => ({ itemId: item.id, quantity })),
      note,
      tableId,
    };
    const signature = JSON.stringify(payload);
    // Keep the key on retry. getRandomValues also works over a local Wi-Fi HTTP connection.
    if (intent.current?.payload !== signature) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
      intent.current = { payload: signature, key };
    }
    try {
      const result = await request<Result>(routes.submit, undefined, "POST", payload, {
        "Idempotency-Key": intent.current.key,
      });
      setAmounts({});
      intent.current = null;
      reported.current.clear();
      if (routes.topic) publishLiveUpdate(routes.topic);
      return result;
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) menu.refresh();
      throw failure;
    } finally {
      submitting.current = false;
    }
  }

  return {
    items,
    amounts,
    lines,
    count,
    total,
    dietary,
    setDietary,
    suggestions: suggestions.filter((item) => available.has(item.id)),
    loading: menu.loading,
    menuError: menu.error,
    unavailableCount,
    clearUnavailable,
    changeQuantity,
    place,
    retry: menu.refresh,
    accept(item: Suggestion) {
      if (seed) report(seed, item.id, true);
      changeQuantity(item.id, 1);
    },
  };
}

export type MenuOrder = ReturnType<typeof useMenuOrder>;
