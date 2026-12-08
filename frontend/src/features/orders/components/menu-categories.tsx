"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "../styles/menu-categories.css";

const artwork = [
  /pizza|পিজ্জা/i,
  /bangla|bengali|fish|seafood|বাংলা|মাছ/i,
  /rice|pulao|polao|ভাত|পোলাও|sides?/i,
  /burgers?|sandwich|বার্গার/i,
  /fried chicken|fast food|wings|চিকেন ফ্রাই/i,
  /pasta|italian|noodles|chinese|পাস্তা/i,
  /mediterranean|hummus|mezze/i,
  /curry|curries|mains?|korma|কারি/i,
  /doi|dahi|yog[hu]*rt|দই/i,
  /caf[eé]|coffee|\btea\b|চা|কফি/i,
  /bir[yi]ani|biryāni|বিরিয়ানি|বিরিয়ানি/i,
  /snacks?|starters?|appeti[sz]ers?|samosa|নাস্তা/i,
  /fal[ou]+da|ফালুদা/i,
  /cakes?|desserts?|sweets?|bakery|মিষ্টি|কেক/i,
  /drinks?|beverages?|juice|smoothie|পানীয়|জুস/i,
];

export function categoryName(category: string) {
  return category.trim() || "Other";
}

const courseOrder = [
  /\b(appeti[sz]ers?|starters?|first course|snacks?|small plates?|mezze|soups?)\b|নাস্তা|স্টার্টার|স্যুপ/i,
  /\b(sides?|salads?|bread|naan|add-ons?)\b|সালাদ|নান/i,
  /\b(drinks?|beverages?|juice|coffee|tea|mocktails?)\b|পানীয়|চা|কফি|জুস/i,
  /\b(desserts?|sweets?|cakes?|ice creams?|bakery|falooda|dahi)\b|ডেজার্ট|মিষ্টি|আইসক্রিম|ফালুদা|দই/i,
];
const courseRanks = [0, 2, 3, 4];
const categoryCollator = new Intl.Collator("en-BD", { sensitivity: "base", numeric: true });

function courseRank(name: string) {
  const rank = courseOrder.findIndex((pattern) => pattern.test(name));
  return courseRanks[rank] ?? 1;
}

export function compareMenuCategories(a: string, b: string) {
  return courseRank(a) - courseRank(b) || categoryCollator.compare(a, b);
}

export function groupMenuItems<T extends { category: string }>(items: readonly T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const category = categoryName(item.category);
    const group = groups.get(category);
    if (group) group.push(item);
    else groups.set(category, [item]);
  }
  return new Map(Array.from(groups).sort(([a], [b]) => compareMenuCategories(a, b)));
}

export function CategoryArt({ name }: { name: string }) {
  const index = artwork.findIndex((pattern) => pattern.test(name));
  const tile = index === -1 ? 15 : index;
  return (
    <span
      className="category-art"
      aria-hidden="true"
      style={{
        backgroundPosition: `${((tile % 4) * 100) / 3}% ${(Math.floor(tile / 4) * 100) / 3}%`,
      }}
    />
  );
}

export function MenuCategories({
  groups,
  value,
  onChange,
  showCounts = false,
}: {
  groups: ReadonlyMap<string, readonly unknown[]>;
  value: string;
  onChange: (value: string) => void;
  showCounts?: boolean;
}) {
  const rail = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState({ back: false, next: false });
  const total = Array.from(groups.values()).reduce((count, items) => count + items.length, 0);
  const categories = [
    ["", total] as const,
    ...Array.from(groups, ([name, items]) => [name, items.length] as const),
  ];

  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    const update = () => {
      const back = element.scrollLeft > 1;
      const next = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setEdges((current) =>
        current.back === back && current.next === next ? current : { back, next },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", update);
    };
  }, [groups.size]);

  function advance(direction: number) {
    const element = rail.current;
    if (!element) return;
    element.scrollBy({
      left: direction * element.clientWidth * 0.8,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  const Heading = showCounts ? "h3" : "h2";
  return (
    <div className="menu-category-picker">
      <div className="menu-category-header">
        <Heading>Categories</Heading>
        {(edges.back || edges.next) && (
          <div className="menu-category-arrows">
            <button
              type="button"
              className="secondary"
              aria-label="Previous categories"
              disabled={!edges.back}
              onClick={() => advance(-1)}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="secondary"
              aria-label="More categories"
              disabled={!edges.next}
              onClick={() => advance(1)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <nav
        ref={rail}
        className="menu-category-rail"
        aria-label="Menu categories"
        data-counts={showCounts}
      >
        {categories.map(([name, count]) => (
          <button
            key={name}
            type="button"
            aria-pressed={value === name}
            onClick={(event) => {
              event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
              onChange(name);
            }}
          >
            <CategoryArt name={name} />
            <span className="menu-category-label" data-long={/^\S{13,}$/u.test(name)}>
              {name || "All items"}
            </span>
            {showCounts && (
              <small>
                {count} {count === 1 ? "item" : "items"}
              </small>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}
