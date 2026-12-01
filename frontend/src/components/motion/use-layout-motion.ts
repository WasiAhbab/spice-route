"use client";

import { useLayoutEffect, useRef } from "react";

const timing = { duration: 340, easing: "cubic-bezier(.2,.82,.24,1)" };

export function useLayoutMotion(layoutKey: string) {
  const root = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string, { left: number; top: number }>());
  const lastWidth = useRef<number>(undefined);

  useLayoutEffect(() => {
    const nodes = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-motion-id]") ?? []);
    const current = new Map(
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return [node.dataset.motionId!, { left: rect.left + scrollX, top: rect.top + scrollY }];
      }),
    );
    const resized = lastWidth.current !== undefined && lastWidth.current !== innerWidth;
    lastWidth.current = innerWidth;
    const prior = positions.current;
    positions.current = current;
    if (resized || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Read every new rectangle before animating any card.
    for (const node of nodes) {
      if (typeof node.animate !== "function") continue;
      const id = node.dataset.motionId!;
      const before = prior.get(id);
      const after = current.get(id)!;
      if (!before) {
        node.animate(
          [
            { opacity: 0.4, transform: "translateY(9px)" },
            { opacity: 1, transform: "none" },
          ],
          timing,
        );
        continue;
      }
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) + Math.abs(dy) < 3) continue;
      // A long jump between lanes on a narrow phone should feel like an arrival.
      const offset = Math.abs(dy) > 260 ? "translateY(14px)" : `translate(${dx}px,${dy}px)`;
      node.animate(
        [
          { transform: offset, opacity: 0.7 },
          { transform: "none", opacity: 1 },
        ],
        timing,
      );
    }
  }, [layoutKey]);

  return root;
}
