"use client";

import { useState } from "react";
import { CircleCheck, CircleMinus, Layers3, Plus, Search } from "lucide-react";
import { request } from "@/lib/api";
import { publishLiveUpdate } from "@/hooks/use-live-resource";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { ScopeSelector } from "@/features/dashboard/components/scope-selector";
import { branchItemDialog, catalogDialog, type CatalogItem } from "./components/catalog-dialogs";
import { CatalogPairings } from "./components/catalog-pairings";
import { CatalogItemRow } from "./components/catalog-item-row";
import {
  CategoryArt,
  MenuCategories,
  categoryName,
  groupMenuItems,
} from "./components/menu-categories";
import "./order.css";
import "./styles/catalog.css";
import "./styles/menu-management.css";
import "./styles/service-flow.css";
import { ModifierEditor } from "./components/modifier-editor";
import { MenuPhotoEditor } from "./components/menu-photo-editor";

const stockOptions = [
  { value: "all", label: "All stock", Icon: Layers3 },
  { value: "in", label: "In stock", Icon: CircleCheck },
  { value: "out", label: "Out of stock", Icon: CircleMinus },
] as const;

export function MenuWorkspace() {
  const { restaurant, branch, session, toast, fail } = useWorkspace();
  const owner = session?.role === "OWNER";
  const catalog = useWorkspaceQuery<CatalogItem[]>(
    owner && restaurant ? `/menu/restaurants/${restaurant}` : null,
  );
  const effective = useWorkspaceQuery<CatalogItem[]>(branch ? `/menu/branches/${branch}` : null);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [modifiers, setModifiers] = useState<CatalogItem>();
  const [photo, setPhoto] = useState<CatalogItem>();
  const [suggestionItem, setSuggestionItem] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [stockFilter, setStockFilter] = useState<(typeof stockOptions)[number]["value"]>("all");
  if (!owner) return <p className="order-panel">Only restaurant owners can edit the catalog.</p>;
  if (!restaurant) return <p className="order-panel">Add a restaurant before building a menu.</p>;

  const branchItems = new Map(effective.data?.map((item) => [item.id, item]));
  const items = (catalog.data ?? [])
    .filter((item) => item.active)
    .map(
      (item) => branchItems.get(item.id) ?? { ...item, base_price: item.price, available: true },
    );
  const groups = groupMenuItems(items);
  const categories = Array.from(groups.keys());
  const selectedCategory = groups.has(category) ? category : "";
  const branchReady = Boolean(branch && effective.data);
  const needle = search.trim().toLocaleLowerCase();
  const shown = groupMenuItems(
    items.filter(
      (item) =>
        (!selectedCategory || categoryName(item.category) === selectedCategory) &&
        (!branchReady || stockFilter === "all" || item.available === (stockFilter === "in")) &&
        `${item.name} ${categoryName(item.category)}`.toLocaleLowerCase().includes(needle),
    ),
  );
  const error = catalog.error || effective.error;

  function refresh() {
    catalog.retry();
    effective.retry();
  }

  function updated(message = "Menu updated") {
    toast(message);
    publishLiveUpdate("menu-availability");
    refresh();
  }

  function remove(item: CatalogItem) {
    setDialog({
      title: `Remove ${item.name}?`,
      description:
        "This removes the item from every branch. Existing order slips keep the original item details.",
      destructive: true,
      submitLabel: "Remove item",
      submit: async () => {
        await request(`/menu/items/${item.id}`, undefined, "DELETE");
        updated();
      },
    });
  }

  return (
    <section className="catalog-workspace">
      <ScopeSelector />
      <section className="panel catalog-panel">
        <div className="catalog-toolbar">
          <div>
            <h2>Restaurant catalog</h2>
            <p className="muted">
              {items.length} {items.length === 1 ? "item" : "items"}
            </p>
          </div>
          <button
            type="button"
            className="catalog-add"
            data-tutorial="menu"
            onClick={() =>
              setDialog(catalogDialog(restaurant, updated, categories, undefined, selectedCategory))
            }
          >
            <Plus size={18} /> Add item
          </button>
        </div>
        {groups.size > 0 && (
          <MenuCategories
            groups={groups}
            value={selectedCategory}
            onChange={setCategory}
            showCounts
          />
        )}
        <div className="catalog-filters">
          <label className="catalog-search">
            <span className="motion-sr-status">Find an item</span>
            <span>
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search names or categories"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </span>
          </label>
          {branchReady && (
            <div className="catalog-stock-filters" role="group" aria-label="Filter by stock">
              {stockOptions.map(({ value, label, Icon }) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={stockFilter === value}
                  onClick={() => setStockFilter(value)}
                >
                  <Icon size={15} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error} <button onClick={refresh}>Retry</button>
          </p>
        )}
        {!catalog.data && catalog.loading ? (
          <p role="status">Loading menu…</p>
        ) : !shown.size ? (
          <p className="catalog-empty">
            {items.length
              ? "No items match these filters."
              : "Add your first dish, side, or drink."}
          </p>
        ) : (
          <div className="catalog-list">
            {Array.from(shown, ([name, entries]) => (
              <section className="catalog-category" key={name} aria-label={name}>
                <div className="menu-group-heading">
                  <CategoryArt name={name} />
                  <h3>{name}</h3>
                </div>
                {entries.map((item) => (
                  <CatalogItemRow
                    key={`${branch}:${item.id}`}
                    item={item}
                    branchReady={branchReady}
                    edit={() => setDialog(catalogDialog(restaurant, updated, categories, item))}
                    choices={() => setModifiers(item)}
                    photo={() => setPhoto(item)}
                    suggestions={() => {
                      setSuggestionItem(item.id);
                      const title = document.getElementById("menu-suggestions-title");
                      title?.focus({ preventScroll: true });
                      title?.scrollIntoView({
                        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                          ? "instant"
                          : "smooth",
                        block: "center",
                      });
                    }}
                    settings={() => setDialog(branchItemDialog(branch, item, updated))}
                    stock={async (available) => {
                      await request(
                        `/menu/branches/${branch}/items/${item.id}/stock`,
                        undefined,
                        "PATCH",
                        { available },
                      );
                      updated(available ? "Item is back in stock" : "Item marked out of stock");
                    }}
                    remove={() => remove(item)}
                    fail={fail}
                  />
                ))}
              </section>
            ))}
          </div>
        )}
      </section>
      <CatalogPairings
        key={`${restaurant}:${branch}`}
        restaurant={restaurant}
        branch={branch}
        items={items}
        branchReady={branchReady}
        itemId={suggestionItem}
        onItemChange={setSuggestionItem}
      />
      {modifiers && (
        <ModifierEditor item={modifiers} saved={updated} close={() => setModifiers(undefined)} />
      )}
      {photo && <MenuPhotoEditor item={photo} saved={updated} close={() => setPhoto(undefined)} />}
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(null)} />}
    </section>
  );
}
