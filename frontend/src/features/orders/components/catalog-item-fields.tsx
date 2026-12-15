"use client";

import { useState } from "react";
import { DishPhotoField } from "./dish-photo-field";
import { Clock3, Leaf } from "lucide-react";
import { menuDietaryTags } from "../menu-dietary-tags";
import type { CatalogItem } from "./catalog-dialogs";
import { CategoryArt, compareMenuCategories } from "./menu-categories";

const starterCategories = [
  "Starters",
  "Mains",
  "Biryani",
  "Rice dishes",
  "Curries",
  "Burgers",
  "Pizza",
  "Sides",
  "Snacks",
  "Dessert",
  "Drinks",
  "Other",
];
const preparationTimes = [5, 10, 15, 20, 30, 45, 60];

function CategoryField({
  initial,
  categories,
}: {
  initial?: string;
  categories: readonly string[];
}) {
  const [value, setValue] = useState(initial ? `category:${initial}` : "");
  const existing = [...new Set(initial ? [...categories, initial] : categories)].sort(
    compareMenuCategories,
  );
  const existingKeys = new Set(existing.map((category) => category.toLowerCase()));
  const suggested = starterCategories
    .filter((category) => !existingKeys.has(category.toLowerCase()))
    .sort(compareMenuCategories);
  const custom = value === "custom";
  const selected = custom ? "" : value.slice("category:".length);

  return (
    <div className="catalog-category-field">
      <label>
        Category
        <span className="catalog-category-select">
          <CategoryArt name={selected} />
          <select value={value} required onChange={(event) => setValue(event.target.value)}>
            <option value="" disabled>
              Choose a category
            </option>
            {existing.length > 0 && (
              <optgroup label="On your menu">
                {existing.map((category) => (
                  <option key={category} value={`category:${category}`}>
                    {category}
                  </option>
                ))}
              </optgroup>
            )}
            {suggested.length > 0 && (
              <optgroup label="Common categories">
                {suggested.map((category) => (
                  <option key={category} value={`category:${category}`}>
                    {category}
                  </option>
                ))}
              </optgroup>
            )}
            <option value="custom">Create a category…</option>
          </select>
        </span>
      </label>
      {custom ? (
        <label className="catalog-custom-field">
          New category name
          <input name="category" maxLength={80} required placeholder="e.g. Lunch specials" />
        </label>
      ) : (
        <input type="hidden" name="category" value={selected} />
      )}
    </div>
  );
}

function PrepTimeField({ minutes }: { minutes: number }) {
  const [value, setValue] = useState(
    preparationTimes.includes(minutes) ? String(minutes) : "custom",
  );
  return (
    <div className="catalog-prep-field">
      <label>
        <span>
          <Clock3 size={15} aria-hidden="true" /> Usual prep time
        </span>
        <select value={value} onChange={(event) => setValue(event.target.value)}>
          {preparationTimes.map((time) => (
            <option key={time} value={time}>
              {time} minutes
            </option>
          ))}
          <option value="custom">Enter another time…</option>
        </select>
      </label>
      {value === "custom" ? (
        <label className="catalog-custom-field">
          Minutes
          <input
            name="prepMinutes"
            type="number"
            min="1"
            max="180"
            step="1"
            required
            defaultValue={minutes}
          />
        </label>
      ) : (
        <input type="hidden" name="prepMinutes" value={value} />
      )}
    </div>
  );
}

export function CatalogItemFields({
  item,
  categories,
  startingCategory,
}: {
  item?: CatalogItem;
  categories: readonly string[];
  startingCategory?: string;
}) {
  const selectedTags = item?.dietary_tags ?? [];
  const tags = [...new Set([...menuDietaryTags, ...selectedTags])];
  return (
    <div className="catalog-item-form">
      <div className="catalog-fields">
        <label>
          Item name
          <input
            name="name"
            autoFocus
            required
            maxLength={120}
            defaultValue={item?.name}
            placeholder="e.g. Chicken biryani"
          />
        </label>
        <CategoryField initial={item?.category || startingCategory} categories={categories} />
        <label>
          Catalog price
          <span className="catalog-money-field">
            <span aria-hidden="true">৳</span>
            <input
              aria-label="Catalog price in taka"
              name="price"
              type="number"
              inputMode="decimal"
              min="0"
              max="9999999999.99"
              step=".01"
              required
              defaultValue={item?.base_price}
              placeholder="0.00"
            />
          </span>
        </label>
        <PrepTimeField minutes={item?.prep_minutes ?? 15} />
      </div>
      {!item && <DishPhotoField />}
      <details
        className="catalog-extra"
        open={selectedTags.length > 0 || Boolean(item?.description) || undefined}
      >
        <summary>
          <Leaf size={17} aria-hidden="true" /> Dietary tags and description <small>Optional</small>
        </summary>
        <div>
          <fieldset className="catalog-tag-options">
            <legend>Dietary tags</legend>
            <div>
              {tags.map((tag) => (
                <label key={tag}>
                  <input
                    type="checkbox"
                    name="dietaryTag"
                    value={tag}
                    defaultChecked={selectedTags.includes(tag)}
                  />
                  <span>{tag}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            Other tags
            <input name="customTags" placeholder="e.g. spicy, contains dairy" maxLength={200} />
          </label>
          <label>
            Description
            <textarea
              name="description"
              maxLength={500}
              rows={2}
              defaultValue={item?.description}
              placeholder="What should guests know about this item?"
            />
          </label>
        </div>
      </details>
    </div>
  );
}
