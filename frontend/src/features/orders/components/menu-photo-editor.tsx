"use client";

import { useEffect, useState } from "react";
import { ResourceDialog } from "@/features/dashboard/components/resource-dialog";
import { request } from "@/lib/api";
import type { MenuItem } from "../order-model";
import { MenuPhoto } from "./menu-photo";

const acceptedTypes = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
const maxInput = 15 * 1024 * 1024;
const maxEdge = 1200;

async function preparedPhoto(file: File) {
  if (!file.size || file.size > maxInput) throw new Error("Choose a photo under 15 MB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This photo could not be opened. Try a JPG, PNG, or WebP file.");
  }
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("This browser could not prepare the photo.");
  }
  try {
    context.fillStyle = "#f7f6f1";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (photo) => {
        if (photo) resolve(photo);
        else reject(new Error("This browser could not save the photo."));
      },
      "image/jpeg",
      0.86,
    );
  });
}

export function MenuPhotoEditor({
  item,
  saved,
  close,
}: {
  item: MenuItem;
  saved: () => void;
  close: () => void;
}) {
  const [selection, setSelection] = useState<File>();
  const [preview, setPreview] = useState("");
  const [remove, setRemove] = useState(false);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    if (!selection || !selection.size || selection.size > maxInput) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(selection);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selection]);

  return (
    <ResourceDialog
      close={close}
      spec={{
        title: `Photo · ${item.name}`,
        description: "This photo appears on the menu at every branch that serves this item.",
        submitLabel: remove ? "Remove photo" : "Save photo",
        fields: (
          <div className="menu-photo-editor">
            {preview && !invalid ? (
              <div className="menu-photo" data-size="preview">
                <img src={preview} alt="Full menu photo preview" onError={() => setInvalid(true)} />
              </div>
            ) : (
              <MenuPhoto
                version={remove ? undefined : item.photo_version}
                size="preview"
                placeholder
                alt={`Current photo of ${item.name}`}
              />
            )}
            <label>
              Choose photo
              <input
                name="photo"
                type="file"
                accept={acceptedTypes}
                disabled={remove}
                aria-describedby="menu-photo-formats"
                onChange={(event) => {
                  setInvalid(false);
                  setSelection(event.currentTarget.files?.[0]);
                }}
              />
            </label>
            <small id="menu-photo-formats">
              JPG, PNG, or WebP up to 15 MB. The entire photo fits inside the frame.
            </small>
            {(invalid || (selection && selection.size > maxInput)) && (
              <p role="alert">Choose a readable JPG, PNG, or WebP photo under 15 MB.</p>
            )}
            {item.photo_version && !selection && (
              <label className="menu-photo-remove">
                <input
                  type="checkbox"
                  checked={remove}
                  onChange={(event) => setRemove(event.target.checked)}
                />
                Remove current photo
              </label>
            )}
          </div>
        ),
        submit: async () => {
          const path = `/menu/items/${item.id}/photo`;
          if (remove) {
            await request(path, undefined, "DELETE");
          } else {
            if (!selection) throw new Error("Choose a photo first.");
            if (invalid) throw new Error("Choose a readable JPG, PNG, or WebP photo.");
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
