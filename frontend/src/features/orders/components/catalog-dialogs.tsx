import { useId } from "react";
import type { DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";
import type { MenuItem } from "../order-model";

export type CatalogItem = MenuItem & { available: boolean; base_price: number; active: boolean };

function CategoryField({ value, categories }: { value?: string; categories: readonly string[] }) {
  const suggestions = useId();
  return (
    <label>
      Category
      <input
        name="category"
        list={suggestions}
        maxLength={80}
        defaultValue={value}
        placeholder="Mains, sides, or drinks"
      />
      <datalist id={suggestions}>
        {categories.map((category) => (
          <option key={category} value={category} />
        ))}
      </datalist>
    </label>
  );
}

export function catalogDialog(
  restaurant: string,
  done: () => void,
  categories: readonly string[],
  item?: CatalogItem,
): DialogSpec {
  return {
    title: item ? `Edit ${item.name}` : "Add a menu item",
    description:
      "These details apply to the restaurant catalog. Set branch prices and availability separately.",
    submitLabel: item ? "Save item" : "Add item",
    fields: (
      <div className="catalog-fields">
        <label>
          Name
          <input name="name" required maxLength={120} defaultValue={item?.name} />
        </label>
        <CategoryField value={item?.category} categories={categories} />
        <label>
          Catalog price (BDT)
          <input
            name="price"
            type="number"
            min="0"
            max="9999999999.99"
            step=".01"
            required
            defaultValue={item?.base_price}
          />
        </label>
        <label>
          Dietary tags
          <input
            name="dietaryTags"
            defaultValue={item?.dietary_tags?.join(", ")}
            placeholder="vegetarian, halal"
          />
        </label>
        <label>
          Usual prep time (minutes)
          <input
            name="prepMinutes"
            type="number"
            min="1"
            max="180"
            step="1"
            required
            defaultValue={item?.prep_minutes ?? 15}
          />
        </label>
        <label className="catalog-wide">
          Description
          <textarea name="description" maxLength={500} rows={3} defaultValue={item?.description} />
        </label>
      </div>
    ),
    submit: async (data) => {
      await request(
        item ? `/menu/items/${item.id}` : `/menu/restaurants/${restaurant}`,
        undefined,
        item ? "PATCH" : "POST",
        {
          name: data.get("name"),
          category: data.get("category"),
          description: data.get("description"),
          price: Number(data.get("price")),
          prepMinutes: Number(data.get("prepMinutes")),
          dietaryTags: [
            ...new Set(
              String(data.get("dietaryTags") ?? "")
                .toLowerCase()
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean),
            ),
          ],
        },
      );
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
