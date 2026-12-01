"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ResourceDialog } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";
import type { MenuItem, ModifierGroup } from "../order-model";

const option = () => ({ id: crypto.randomUUID(), name: "", price: 0 });

export function ModifierEditor({
  item,
  close,
  saved,
}: {
  item: MenuItem;
  close: () => void;
  saved: () => void;
}) {
  const [groups, setGroups] = useState(item.modifier_groups ?? []);
  function update(id: string, change: (group: ModifierGroup) => ModifierGroup) {
    setGroups((current) => current.map((group) => (group.id === id ? change(group) : group)));
  }

  return (
    <ResourceDialog
      close={close}
      spec={{
        title: `Choices for ${item.name}`,
        description:
          "Set what guests can choose and enter allergen information verified by your team.",
        submitLabel: "Save choices",
        fields: (
          <div className="service-choices">
            <label>
              Allergen information
              <textarea
                name="allergenNote"
                maxLength={400}
                rows={3}
                defaultValue={item.allergen_note}
                placeholder="Ingredients and cross-contact information"
              />
            </label>
            {groups.map((group, index) => (
              <fieldset className="service-choice-group" key={group.id}>
                <legend>Group {index + 1}</legend>
                <label>
                  Group name
                  <input
                    required
                    maxLength={80}
                    value={group.name}
                    onChange={(e) =>
                      update(group.id, (value) => ({ ...value, name: e.target.value }))
                    }
                  />
                </label>
                <div className="service-two">
                  <label>
                    Minimum choices
                    <input
                      type="number"
                      min={0}
                      max={group.max}
                      required
                      value={group.min}
                      onChange={(e) =>
                        update(group.id, (value) => ({ ...value, min: Number(e.target.value) }))
                      }
                    />
                  </label>
                  <label>
                    Maximum choices
                    <input
                      type="number"
                      min={Math.max(1, group.min)}
                      max={group.options.length}
                      required
                      value={group.max}
                      onChange={(e) =>
                        update(group.id, (value) => ({ ...value, max: Number(e.target.value) }))
                      }
                    />
                  </label>
                </div>
                {group.options.map((entry, n) => (
                  <div className="service-option-edit" key={entry.id}>
                    <label>
                      Choice {n + 1}
                      <input
                        required
                        maxLength={80}
                        value={entry.name}
                        onChange={(e) =>
                          update(group.id, (value) => ({
                            ...value,
                            options: value.options.map((current) =>
                              current.id === entry.id
                                ? { ...current, name: e.target.value }
                                : current,
                            ),
                          }))
                        }
                      />
                    </label>
                    <label>
                      Extra ৳
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={100000}
                        step="0.01"
                        required
                        value={entry.price}
                        onChange={(e) =>
                          update(group.id, (value) => ({
                            ...value,
                            options: value.options.map((current) =>
                              current.id === entry.id
                                ? { ...current, price: Number(e.target.value) }
                                : current,
                            ),
                          }))
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="secondary"
                      aria-label={`Remove choice ${n + 1}`}
                      disabled={group.options.length < 2}
                      onClick={() =>
                        update(group.id, (value) => {
                          const options = value.options.filter(
                            (current) => current.id !== entry.id,
                          );
                          return {
                            ...value,
                            options,
                            min: Math.min(value.min, options.length),
                            max: Math.min(value.max, options.length),
                          };
                        })
                      }
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <div className="service-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={group.options.length >= 12}
                    onClick={() =>
                      update(group.id, (value) => ({
                        ...value,
                        options: [...value.options, option()],
                      }))
                    }
                  >
                    <Plus size={16} /> Add choice
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      setGroups((current) => current.filter((value) => value.id !== group.id))
                    }
                  >
                    Remove group
                  </button>
                </div>
              </fieldset>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={groups.length >= 8}
              onClick={() =>
                setGroups((current) => [
                  ...current,
                  {
                    id: crypto.randomUUID(),
                    name: "",
                    min: 0,
                    max: 1,
                    options: [option()],
                  },
                ])
              }
            >
              <Plus size={16} /> Add option group
            </button>
          </div>
        ),
        submit: async (data) => {
          await request(`/menu/items/${item.id}/modifiers`, undefined, "PATCH", {
            groups,
            allergenNote: String(data.get("allergenNote") ?? ""),
          });
          saved();
        },
      }}
    />
  );
}
