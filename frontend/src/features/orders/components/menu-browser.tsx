"use client";

import { useState } from "react";
import { Leaf, Minus, Plus, Search, Soup, Sparkles } from "lucide-react";
import type { MenuOrder } from "../hooks/use-menu-order";
import { money, readModifierGroups, type MenuItem } from "../order-model";
import { menuDietaryTags } from "../menu-dietary-tags";
import { ItemChoices } from "./item-choices";
import { MenuPhoto } from "./menu-photo";
import { MenuItemCard } from "./menu-item-card";
import { CategoryArt, MenuCategories, categoryName, groupMenuItems } from "./menu-categories";
import "../styles/menu-item-detail.css";

export function Quantity({
  item,
  count,
  change,
  disabled = false,
  addDisabled = false,
}: {
  item: MenuItem;
  count: number;
  change: (delta: number) => void;
  disabled?: boolean;
  addDisabled?: boolean;
}) {
  if (count === 0)
    return (
      <button
        className="menu-add"
        type="button"
        disabled={disabled || addDisabled}
        onClick={() => change(1)}
        aria-label={`Add ${item.name}`}
      >
        <Plus size={18} /> Add
      </button>
    );
  return (
    <div className="menu-quantity" role="group" aria-label={`Quantity for ${item.name}`}>
      <button
        aria-label={`Remove one ${item.name}`}
        type="button"
        disabled={disabled}
        onClick={() => change(-1)}
      >
        <Minus size={17} />
      </button>
      <output key={count} className="motion-tally">
        {count}
      </output>
      <button
        aria-label={`Add one ${item.name}`}
        type="button"
        disabled={disabled || addDisabled || count >= 50}
        onClick={() => change(1)}
      >
        <Plus size={17} />
      </button>
    </div>
  );
}

export function MenuBrowser({ order }: { order: MenuOrder }) {
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [customizing, setCustomizing] = useState<{ item: MenuItem; suggestionSource?: string }>();
  const { items, amounts, dietary, setDietary, suggestions } = order;
  const categories = groupMenuItems(items);
  const activeCategory = categories.has(category) ? category : "";
  const needle = query.trim().toLocaleLowerCase();
  const visible = (categories.get(activeCategory) ?? [...categories.values()].flat()).filter(
    (item) =>
      [item.name, item.description, categoryName(item.category)].some((text) =>
        text?.toLocaleLowerCase().includes(needle),
      ),
  );
  const visibleGroups = groupMenuItems(visible);
  const detail = customizing && items.find((item) => item.id === customizing.item.id);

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
            {menuDietaryTags.map((tag) => (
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
      {categories.size > 0 && (
        <div className="menu-categories">
          <MenuCategories groups={categories} value={activeCategory} onChange={setCategory} />
        </div>
      )}
      {!visible.length && (
        <div className="order-panel" role="status">
          <p>No dishes match your search and category.</p>
          <button
            className="secondary"
            type="button"
            onClick={() => {
              setQuery("");
              setCategory("");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      {Array.from(visibleGroups, ([name, dishes]) => (
        <section className="menu-group" aria-label={name} key={name}>
          <div className="menu-group-heading">
            <CategoryArt name={name} />
            <h2>{name}</h2>
          </div>
          <div className="menu-item-grid">
            {dishes.map((item) => {
              const open = () => setCustomizing({ item });
              const choices = readModifierGroups(item.modifier_groups);
              const totalQuantity = amounts[item.id] ?? 0;
              const plainQuantity =
                order.lines.find(
                  (line) => line.itemId === item.id && !line.note && !line.optionIds.length,
                )?.quantity ?? 0;
              const customizedQuantity = totalQuantity - plainQuantity;
              const actions = choices.unreadable ? (
                <button
                  type="button"
                  className="menu-add"
                  disabled
                  title="Dish choices are temporarily unavailable"
                >
                  Choices unavailable
                </button>
              ) : choices.groups.length ? (
                <button
                  type="button"
                  className="menu-add"
                  disabled={order.pending}
                  aria-label={`Choose options for ${item.name}`}
                  onClick={open}
                >
                  <Plus size={17} aria-hidden="true" /> Choose options
                </button>
              ) : (
                <div className="menu-item-quantity-actions">
                  {customizedQuantity > 0 && (
                    <small>{customizedQuantity} with notes in order</small>
                  )}
                  <Quantity
                    item={item}
                    disabled={order.pending}
                    addDisabled={totalQuantity >= 50}
                    count={plainQuantity}
                    change={(delta) => order.changeQuantity(item.id, delta)}
                  />
                </div>
              );
              return <MenuItemCard key={item.id} item={item} open={open} actions={actions} />;
            })}
          </div>
        </section>
      ))}
      {!!suggestions.length && (
        <section className="order-suggestions" data-motion="enter">
          <h2>
            <Sparkles size={21} aria-hidden="true" /> Goes well with your picks
          </h2>
          <div className="menu-suggestion-grid">
            {suggestions.map((item) => {
              const source = items.find((entry) => entry.id === item.source_item_id);
              const choices = readModifierGroups(item.modifier_groups);
              return (
                <div className="menu-suggestion" key={item.id}>
                  <MenuPhoto
                    version={item.photo_version}
                    size="thumbnail"
                    fallback={<CategoryArt name={`${item.name} ${item.category}`} />}
                  />
                  <div>
                    {source && <small className="menu-suggestion-source">With {source.name}</small>}
                    <strong>{item.name}</strong>
                    <small>
                      {item.reason} · {money(item.price)}
                    </small>
                  </div>
                  <button
                    className="menu-add"
                    type="button"
                    disabled={order.pending || choices.unreadable}
                    onClick={() => {
                      if (choices.unreadable) return;
                      if (choices.groups.length)
                        setCustomizing({ item, suggestionSource: item.source_item_id });
                      else order.add(item, [], "", item.source_item_id);
                    }}
                    aria-label={`Add suggested ${item.name}`}
                  >
                    <Plus size={17} aria-hidden="true" /> Add
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {customizing && (
        <ItemChoices
          key={customizing.item.id}
          item={detail ?? customizing.item}
          canAdd={
            !!detail &&
            detail.available !== false &&
            !order.pending &&
            (amounts[detail.id] ?? 0) < 50
          }
          close={() => setCustomizing(undefined)}
          add={(choices, note) => {
            if (detail) order.add(detail, choices, note, customizing.suggestionSource);
          }}
        />
      )}
    </div>
  );
}
