"use client";

import { useState } from "react";
import { ImagePlus, Plus, Search } from "lucide-react";
import { request } from "@/lib/api";
import { publishLiveUpdate } from "@/hooks/use-live-resource";
import { useWorkspace, useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { ResourceDialog, type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { ScopeSelector } from "@/features/dashboard/components/scope-selector";
import { branchItemDialog, catalogDialog, type CatalogItem } from "./components/catalog-dialogs";
import { CatalogPairings } from "./components/catalog-pairings";
import { money } from "./order-model";
import "./order.css";
import "./styles/catalog.css";
import "./styles/service-flow.css";
import { ModifierEditor } from "./components/modifier-editor";
import { MenuPhoto } from "./components/menu-photo";
import { MenuPhotoEditor } from "./components/menu-photo-editor";

export function MenuWorkspace() {
  const { restaurant, branch, session, toast } = useWorkspace();
  const owner = session?.role === "OWNER";
  const catalog = useWorkspaceQuery<CatalogItem[]>(
    owner && restaurant ? `/menu/restaurants/${restaurant}` : null,
  );
  const effective = useWorkspaceQuery<CatalogItem[]>(branch ? `/menu/branches/${branch}` : null);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [modifiers, setModifiers] = useState<CatalogItem>();
  const [photo, setPhoto] = useState<CatalogItem>();
  const [search, setSearch] = useState("");
  if (!owner) return <p className="order-panel">Only restaurant owners can edit the catalog.</p>;
  if (!restaurant) return <p className="order-panel">Add a restaurant before building a menu.</p>;

  const branchItems = new Map(effective.data?.map((item) => [item.id, item]));
  const items = (catalog.data ?? [])
    .filter((item) => item.active)
    .map(
      (item) => branchItems.get(item.id) ?? { ...item, base_price: item.price, available: true },
    );
  const visible = items.filter((item) =>
    `${item.name} ${item.category}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const error = catalog.error || effective.error;

  function refresh() {
    catalog.retry();
    effective.retry();
  }

  function updated() {
    toast("Menu updated");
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
      <section className="panel">
        <div className="catalog-toolbar">
          <div>
            <h2>Restaurant catalog</h2>
            <p className="muted">
              {items.length} {items.length === 1 ? "item" : "items"}
            </p>
          </div>
          <button onClick={() => setDialog(catalogDialog(restaurant, updated))}>
            <Plus size={18} /> Add item
          </button>
        </div>
        <label className="catalog-search">
          <span>Find an item</span>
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
        {error && (
          <p className="error" role="alert">
            {error} <button onClick={refresh}>Retry</button>
          </p>
        )}
        {!catalog.data && catalog.loading ? (
          <p role="status">Loading menu…</p>
        ) : !visible.length ? (
          <p className="catalog-empty">
            {items.length ? "No items match your search." : "Add your first dish, side, or drink."}
          </p>
        ) : (
          <div className="catalog-list">
            {visible.map((item) => (
              <article className="catalog-row" key={item.id}>
                <div className="catalog-item-details">
                  <MenuPhoto version={item.photo_version} size="thumbnail" placeholder />
                  <div>
                    <small>{item.category}</small>
                    <h3>{item.name}</h3>
                    {item.description && <p>{item.description}</p>}
                  </div>
                </div>
                <div>
                  <strong>{money(item.price)}</strong>
                  {branch && (
                    <small>
                      {item.available ? "Available" : "Out of stock"}
                      {item.price !== item.base_price ? " · Branch price" : ""}
                    </small>
                  )}
                </div>
                <div className="catalog-actions">
                  <button
                    className="secondary"
                    onClick={() => setDialog(catalogDialog(restaurant, updated, item))}
                  >
                    Edit item
                  </button>
                  <button type="button" className="secondary" onClick={() => setModifiers(item)}>
                    Choices & allergens
                  </button>
                  <button type="button" className="secondary" onClick={() => setPhoto(item)}>
                    <ImagePlus size={16} aria-hidden="true" />
                    {item.photo_version ? "Edit photo" : "Add photo"}
                  </button>
                  {branch && (
                    <button
                      className="secondary"
                      onClick={() => setDialog(branchItemDialog(branch, item, updated))}
                    >
                      Branch settings
                    </button>
                  )}
                  <button className="secondary" onClick={() => remove(item)}>
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <CatalogPairings
        key={`${restaurant}:${branch}`}
        restaurant={restaurant}
        branch={branch}
        items={items}
      />
      {modifiers && (
        <ModifierEditor item={modifiers} saved={updated} close={() => setModifiers(undefined)} />
      )}
      {photo && <MenuPhotoEditor item={photo} saved={updated} close={() => setPhoto(undefined)} />}
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(null)} />}
    </section>
  );
}
