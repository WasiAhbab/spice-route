"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, X } from "lucide-react";
import { MenuPhoto } from "./menu-photo";

const acceptedTypes = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
const maxInput = 15 * 1024 * 1024;
const maxEdge = 1200;

export async function preparedPhoto(file: File) {
  if (!file.size || file.size > maxInput) throw new Error("Choose a photo under 15 MB.");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPG, PNG, or WebP file.");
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
        if (photo && photo.size > 2 * 1024 * 1024) reject(new Error("Try a smaller photo."));
        else if (photo) resolve(photo);
        else reject(new Error("This browser could not save the photo."));
      },
      "image/jpeg",
      0.86,
    );
  });
}

export function DishPhotoField({ current }: { current?: string | null }) {
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [remove, setRemove] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const hint = useId();

  useEffect(() => {
    if (!file || !file.size || file.size > maxInput) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(next?: File) {
    setInvalid(false);
    setFile(next);
    if (!next && input.current) input.current.value = "";
  }

  return (
    <div className="dish-photo-field">
      {preview && !invalid ? (
        <Image
          unoptimized
          width={86}
          height={86}
          src={preview}
          alt="Selected dish preview"
          onError={() => setInvalid(true)}
        />
      ) : (
        <MenuPhoto
          version={remove ? undefined : current}
          size="thumbnail"
          placeholder
          alt="Current dish"
        />
      )}
      <div>
        <label className="dish-choose">
          <ImagePlus aria-hidden="true" size={17} />
          {file ? "Change photo" : "Choose photo"}
          <input
            ref={input}
            type="file"
            name="photo"
            accept={acceptedTypes}
            disabled={remove}
            aria-describedby={hint}
            onChange={(event) => choose(event.target.files?.[0])}
          />
        </label>
        <small id={hint}>{file ? file.name : "Optional · JPG, PNG or WebP up to 15 MB"}</small>
        {(invalid || (file && (!file.size || file.size > maxInput))) && (
          <p role="alert">Choose a readable JPG, PNG or WebP under 15 MB.</p>
        )}
        {file && (
          <button className="secondary" type="button" onClick={() => choose()}>
            <X size={15} aria-hidden="true" /> Clear selection
          </button>
        )}
        {current && !file && (
          <label className="menu-photo-remove">
            <input
              type="checkbox"
              name="remove"
              checked={remove}
              onChange={(event) => setRemove(event.target.checked)}
            />
            Remove current photo
          </label>
        )}
      </div>
    </div>
  );
}
