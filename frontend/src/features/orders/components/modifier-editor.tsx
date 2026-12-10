"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ResourceDialog } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";
import type { MenuItem, ModifierGroup } from "../order-model";

const option = () => ({ id: crypto.randomUUID(), name: "", price: 0 });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readGroups(value: unknown): { groups: ModifierGroup[]; unreadable: boolean } {
  let source = value;
  if (typeof source === "string") {
    try {
      source = JSON.parse(source) as unknown;
    } catch {
      return { groups: [], unreadable: true };
    }
  }

  // Older API responses can expose a JSON tree wrapper instead of the JSON array itself.
  if (isRecord(source)) {
    if (source.nodeType === "ARRAY" && source.empty === true) {
      return { groups: [], unreadable: false };
    }
    source = source.elements ?? source.groups ?? source.value ?? source;
  }
  if (!Array.isArray(source)) {
    return { groups: [], unreadable: source != null && source !== "" };
  }

  let unreadable = false;
  const groups = source.flatMap((entry): ModifierGroup[] => {
    if (!isRecord(entry) || !Array.isArray(entry.options)) {
      unreadable = true;
      return [];
    }
    const options = entry.options.flatMap((choice): ModifierGroup["options"] => {
      if (!isRecord(choice)) {
        unreadable = true;
        return [];
      }
      const price = Number(choice.price ?? 0);
      return [
        {
          id: typeof choice.id === "string" ? choice.id : crypto.randomUUID(),
          name: typeof choice.name === "string" ? choice.name : "",
          price: Number.isFinite(price) && price >= 0 ? price : 0,
        },
      ];
    });
    if (!options.length) {
      unreadable = true;
      return [];
    }
    const max = Math.min(options.length, Math.max(1, Number(entry.max) || 1));
    const min = Math.min(max, Math.max(0, Number(entry.min) || 0));
    return [
      {
        id: typeof entry.id === "string" ? entry.id : crypto.randomUUID(),
        name: typeof entry.name === "string" ? entry.name : "",
        min,
        max,
        options,
      },
    ];
  });
  return { groups, unreadable };
}

export function ModifierEditor({
  item,
  close,
  saved,
}: {
  item: MenuItem;
  close: () => void;
  saved: () => void;
}) {
  const [initial] = useState(() => readGroups(item.modifier_groups));
  const [groups, setGroups] = useState(initial.groups);
  const [unreadable, setUnreadable] = useState(initial.unreadable);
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
            {unreadable && (
              <div className="dialog-error" role="alert">
                Some saved choices could not be read. Your allergen note is still available. To
                replace the unreadable choices, start a fresh set below.
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setGroups([]);
                    setUnreadable(false);
                  }}
                >
                  Start a fresh set of choices
                </button>
              </div>
            )}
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
          if (unreadable) {
            throw new Error("Choose “Start a fresh set of choices” before saving this item.");
          }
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
