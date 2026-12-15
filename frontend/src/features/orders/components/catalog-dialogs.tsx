import { preparedPhoto } from "./dish-photo-field";
import { CatalogItemFields } from "./catalog-item-fields";
import type { DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";
import type { MenuItem } from "../order-model";

export type CatalogItem = MenuItem & { available: boolean; base_price: number; active: boolean };

export function catalogDialog(
  restaurant: string,
  done: () => void,
  categories: readonly string[],
  item?: CatalogItem,
  startingCategory?: string,
): DialogSpec {
  return {
    title: item ? `Edit ${item.name}` : "Add a menu item",
    description: "Set the details shared by all branches.",
    submitLabel: item ? "Save item" : "Add item",
    className: "catalog-item-dialog",
    fields: (
      <CatalogItemFields item={item} categories={categories} startingCategory={startingCategory} />
    ),
    submit: async (data) => {
      const category = String(data.get("category") ?? "").trim();
      if (!category) throw new Error("Choose a category or enter a new category name.");
      const canonicalCategory =
        categories.find((entry) => entry.toLowerCase() === category.toLowerCase()) ?? category;
      const tags = [
        ...data.getAll("dietaryTag"),
        ...String(data.get("customTags") ?? "").split(","),
      ];
      const dietaryTags = [
        ...new Set(tags.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean)),
      ];
      if (dietaryTags.length > 20 || dietaryTags.some((tag) => tag.length > 40)) {
        throw new Error("Use up to 20 dietary tags, with at most 40 characters per tag.");
      }
      const details = {
        name: data.get("name"),
        category: canonicalCategory,
        description: data.get("description"),
        price: Number(data.get("price")),
        prepMinutes: Number(data.get("prepMinutes")),
        dietaryTags,
      };
      const photo = data.get("photo");
      if (item) {
        await request(`/menu/items/${item.id}`, undefined, "PATCH", details);
      } else {
        const path = `/menu/restaurants/${restaurant}`;
        if (photo instanceof File && photo.name) {
          const payload = new FormData();
          payload.append("item", new Blob([JSON.stringify(details)], { type: "application/json" }));
          payload.append("photo", await preparedPhoto(photo), "dish.jpg");
          await request(path, undefined, "POST", payload);
        } else {
          await request(path, undefined, "POST", details);
        }
      }
      done();
    },
  };
}

export function branchItemDialog(branch: string, item: CatalogItem, done: () => void): DialogSpec {
  return {
    title: `Branch settings · ${item.name}`,
    description: "An empty price override uses the restaurant catalog price.",
    submitLabel: "Save branch settings",
    fields: (
      <div className="catalog-fields">
        <label>
          Branch price override (BDT)
          <input
            name="price"
            type="number"
            min="0"
            max="9999999999.99"
            step=".01"
            defaultValue={item.price === item.base_price ? "" : item.price}
          />
        </label>
        <label>
          Availability
          <select name="available" defaultValue={item.available ? "yes" : "no"}>
            <option value="yes">In stock</option>
            <option value="no">Out of stock</option>
          </select>
        </label>
      </div>
    ),
    submit: async (data) => {
      const price = String(data.get("price") ?? "").trim();
      await request(`/menu/branches/${branch}/items/${item.id}`, undefined, "PATCH", {
        available: data.get("available") === "yes",
        priceOverride: price === "" ? null : Number(price),
      });
      done();
    },
  };
}
