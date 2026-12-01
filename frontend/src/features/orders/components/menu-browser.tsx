"use client";

import { useState } from "react";
import { Leaf, Minus, Plus, Search, Soup, Sparkles } from "lucide-react";
import type { MenuOrder } from "../hooks/use-menu-order";
import { money, type MenuItem } from "../order-model";

export function Quantity({
  item,
  count,
  change,
}: {
  item: MenuItem;
  count: number;
  change: (delta: number) => void;
}) {
  if (count === 0)
    return (
      <button
        className="menu-add"
        type="button"
        onClick={() => change(1)}
        aria-label={`Add ${item.name}`}
      >
        <Plus size={18} /> Add
      </button>
    );
  return (
    <div className="menu-quantity" role="group" aria-label={`Quantity for ${item.name}`}>
      <button aria-label={`Remove one ${item.name}`} type="button" onClick={() => change(-1)}>
        <Minus size={17} />
      </button>
      <output key={count} className="motion-tally">
        {count}
      </output>
      <button
        aria-label={`Add one ${item.name}`}
        type="button"
        disabled={count >= 50}
        onClick={() => change(1)}
      >
        <Plus size={17} />
      </button>
    </div>
  );
}

const preferences = ["vegetarian", "vegan", "halal", "gluten-free", "dairy-free", "nut-free"];

export function MenuBrowser({ order }: { order: MenuOrder }) {
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const { items, amounts, dietary, setDietary, suggestions } = order;
  const categories = [...new Set(items.map((item) => item.category))];
  const needle = query.trim().toLocaleLowerCase();
  const visible = items.filter(
    (item) =>
      (!category || item.category === category) &&
      [item.name, item.description, item.category].some((text) =>
        text?.toLocaleLowerCase().includes(needle),
      ),
  );

  if (order.loading && !items.length)
    return (
      <div className="menu-skeleton" role="status" aria-label="Loading menu">
        {[0, 1, 2].map((row) => (
          <div aria-hidden="true" key={row} />
        ))}
      </div>
    );
  if (order.menuError && !items.length)
    return (
      <div className="order-panel" role="alert">
        <h2>Menu unavailable</h2>
        <p>{order.menuError}</p>
        <button onClick={order.retry}>Retry menu</button>
      </div>
    );
  if (!items.length && !order.unavailableCount)
    return (
      <div className="order-panel menu-empty">
        <Soup aria-hidden="true" />
        <h2>No items available</h2>
        <p>Ask a team member for today’s options.</p>
      </div>
    );

  return (
    <div className="menu-browser">
      {order.menuError && (
        <div className="error" role="alert">
          Availability could not refresh. <button onClick={order.retry}>Refresh menu</button>
        </div>
      )}
      {order.unavailableCount > 0 && (
        <div className="cart-stock-notice" role="status">
          <span>Some selections are no longer available.</span>
          <button className="secondary" onClick={order.clearUnavailable}>
            Remove unavailable items
          </button>
        </div>
      )}
      <div className="menu-tools">
        <label className="menu-search">
          <span>Search menu</span>
          <span>
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by dish or category"
            />
          </span>
        </label>
        <details className="menu-preferences">
          <summary>
            <Leaf size={17} aria-hidden="true" /> Dietary preferences{" "}
            {dietary.length > 0 && <span>({dietary.length})</span>}
          </summary>
          <p>Filters pairing suggestions. For allergies, confirm ingredients with staff.</p>
          <fieldset aria-label="Dietary preferences for pairing suggestions">
            {preferences.map((tag) => (
              <label key={tag}>
                <input
                  type="checkbox"
                  checked={dietary.includes(tag)}
                  onChange={(event) =>
                    setDietary(
                      event.target.checked
                        ? [...dietary, tag]
                        : dietary.filter((value) => value !== tag),
                    )
                  }
                />
                {tag}
              </label>
            ))}
          </fieldset>
        </details>
      </div>
      <nav className="order-cats" aria-label="Menu categories">
        <button aria-pressed={!category} onClick={() => setCategory("")}>
          All items
        </button>
        {categories.map((value) => (
          <button key={value} aria-pressed={category === value} onClick={() => setCategory(value)}>
            {value}
          </button>
        ))}
      </nav>
      {!visible.length && (
        <p className="order-panel">No matching items. Try another category or search.</p>
      )}
      <div className="order-grid">
        {visible.map((item) => (
          <article className="menu-item" key={item.id}>
            <div>
              <small className="menu-category">{item.category}</small>
              <h2>{item.name}</h2>
              {item.description && <p>{item.description}</p>}
              {!!item.dietary_tags?.length && (
                <div className="menu-tags">
                  {item.dietary_tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              )}
            </div>
            <div className="menu-item-actions">
              <strong>{money(item.price)}</strong>
              <Quantity
                item={item}
                count={amounts[item.id] ?? 0}
                change={(delta) => order.changeQuantity(item.id, delta)}
              />
            </div>
          </article>
        ))}
      </div>
      {!!suggestions.length && (
        <section className="order-suggestions" data-motion="enter">
          <h2>
            <Sparkles size={21} aria-hidden="true" /> Goes well with your picks
          </h2>
          {suggestions.map((item) => (
            <div className="menu-suggestion" key={item.id}>
              <div>
                <strong>{item.name}</strong>
                <small>
                  {item.reason} · {money(item.price)}
                </small>
              </div>
              <button
                className="menu-add"
                onClick={() => order.accept(item)}
                aria-label={`Add suggested ${item.name}`}
              >
                <Plus size={17} /> Add
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
