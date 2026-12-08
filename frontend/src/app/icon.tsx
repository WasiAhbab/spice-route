import { Leaf } from "lucide-react";
import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 15,
        background: "#18392c",
        color: "#fff2d9",
      }}
    >
      <Leaf size={39} strokeWidth={2} />
    </div>,
    size,
  );
}
