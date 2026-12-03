"use client";

import { useState, type ReactNode } from "react";
import { ImageIcon } from "lucide-react";
import "../styles/menu-photos.css";

type PhotoSize = "card" | "thumbnail" | "preview" | "detail";

export function photoUrl(version: string) {
  return `/api/spice/public/menu/photos/${version}`;
}

export function MenuPhoto({
  version,
  size = "card",
  placeholder = false,
  alt = "",
  fallback,
}: {
  version?: string | null;
  size?: PhotoSize;
  placeholder?: boolean;
  alt?: string;
  fallback?: ReactNode;
}) {
  const [failedVersion, setFailedVersion] = useState<string>();
  const visible = version && failedVersion !== version;
  if (!visible && !placeholder && !fallback) return null;

  return (
    <span className="menu-photo" data-size={size} data-has-photo={Boolean(visible)}>
      {visible ? (
        <img
          src={photoUrl(version)}
          alt={alt}
          loading={size === "thumbnail" || size === "card" ? "lazy" : "eager"}
          decoding="async"
          onError={() => setFailedVersion(version)}
        />
      ) : (
        (fallback ?? <ImageIcon size={21} aria-hidden="true" />)
      )}
    </span>
  );
}
