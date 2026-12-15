"use client";

import { ResourceDialog } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";
import type { MenuItem } from "../order-model";
import { DishPhotoField, preparedPhoto } from "./dish-photo-field";

export function MenuPhotoEditor({
  item,
  saved,
  close,
}: {
  item: MenuItem;
  saved: () => void;
  close: () => void;
}) {
  return (
    <ResourceDialog
      close={close}
      spec={{
        title: `Photo · ${item.name}`,
        description: "This photo appears on the menu at every branch that serves this item.",
        submitLabel: "Save changes",
        fields: <DishPhotoField current={item.photo_version} />,
        submit: async (data) => {
          const selection = data.get("photo");
          const path = `/menu/items/${item.id}/photo`;
          if (data.has("remove")) {
            await request(path, undefined, "DELETE");
          } else {
            if (!(selection instanceof File) || !selection.name)
              throw new Error("Choose a photo first.");
            const payload = new FormData();
            payload.append("photo", await preparedPhoto(selection), "menu-photo.jpg");
            await request(path, undefined, "POST", payload);
          }
          saved();
        },
      }}
    />
  );
}
