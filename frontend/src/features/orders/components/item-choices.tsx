"use client";

import { useState } from "react";
import { ResourceDialog } from "@/features/dashboard/components/resource-dialog";
import { money, readModifierGroups, type MenuItem } from "../order-model";
import { MenuItemInformation } from "./menu-item-card";
import { MenuPhoto } from "./menu-photo";

export function ItemChoices({
  item,
  add,
  close,
  canAdd,
}: {
  item: MenuItem;
  add: (choices: string[], note: string) => void;
  close: () => void;
  canAdd: boolean;
}) {
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const choices = readModifierGroups(item.modifier_groups);
  const groups = choices.groups;
  const canPlaceOrder = canAdd && !choices.unreadable;
  const selectedPrice = groups.reduce((total, group) => {
    const picked = selected[group.id] ?? [];
    return (
      total +
      group.options.reduce(
        (sum, option) => sum + (picked.includes(option.id) ? option.price : 0),
        0,
      )
    );
  }, item.price);

  const description = [
    item.category,
    money(item.price) + (groups.length ? " base price" : ""),
  ].join(" · ");
  const fields = (
    <div className="menu-detail-content">
      <MenuItemInformation item={item} />
      {canPlaceOrder ? (
        <>
          {groups.map((group) => (
            <fieldset key={group.id} className="service-choice-group">
              <legend>{group.name}</legend>
              <small>
                {group.min === group.max
                  ? `Choose ${group.min}`
                  : `Choose ${group.min} to ${group.max}`}
              </small>
              {group.max === 1 && group.min === 0 && (
                <label>
                  <input
                    name={group.id}
                    type="radio"
                    value=""
                    checked={!selected[group.id]?.length}
                    onChange={() => setSelected((current) => ({ ...current, [group.id]: [] }))}
                  />{" "}
                  None
                </label>
              )}
              {group.options.map((option) => (
                <label key={option.id}>
                  <input
                    name={group.id}
                    type={group.max === 1 ? "radio" : "checkbox"}
                    value={option.id}
                    checked={selected[group.id]?.includes(option.id) ?? false}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setSelected((current) => {
                        const picked = current[group.id] ?? [];
                        const next =
                          group.max === 1
                            ? [option.id]
                            : checked
                              ? [...picked, option.id]
                              : picked.filter((id) => id !== option.id);
                        return { ...current, [group.id]: next };
                      });
                    }}
                  />
                  <span>{option.name}</span>
                  {option.price > 0 && <small>+{money(option.price)}</small>}
                </label>
              ))}
            </fieldset>
          ))}
          <label className="menu-detail-note">
            Note for this item
            <textarea name="lineNote" rows={2} maxLength={180} placeholder="Optional" />
          </label>
        </>
      ) : (
        <p role="status">
          {choices.unreadable
            ? "This dish’s choices are temporarily unavailable. Please ask a team member for help."
            : item.available === false
              ? "This item is out of stock at this branch."
              : "This item can’t be added to the current order right now."}
        </p>
      )}
    </div>
  );

  return (
    <ResourceDialog
      close={close}
      className="menu-detail-dialog"
      media={
        item.photo_version && (
          <div className="menu-detail-media">
            <MenuPhoto version={item.photo_version} size="detail" placeholder />
          </div>
        )
      }
      spec={
        canPlaceOrder
          ? {
              title: item.name,
              description,
              submitLabel: `Add to order · ${money(selectedPrice)}`,
              fields,
              submit: async (form) => {
                const choices = groups.flatMap((group) => {
                  const selected = form.getAll(group.id).map(String).filter(Boolean);
                  if (selected.length < group.min || selected.length > group.max) {
                    throw new Error(
                      group.min === group.max
                        ? `Choose ${group.min} in ${group.name}.`
                        : `Choose ${group.min} to ${group.max} in ${group.name}.`,
                    );
                  }
                  return selected;
                });
                add(choices, String(form.get("lineNote") ?? "").trim());
              },
            }
          : {
              title: item.name,
              description,
              fields,
              dismissLabel: "Back to menu",
            }
      }
    />
  );
}
