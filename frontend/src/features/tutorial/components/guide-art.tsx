import Image from "next/image";
import type { GuideSpeaker } from "../lessons";

export function GuideEmblem({
  size = 440,
  className,
  alt = "",
}: {
  size?: number;
  className?: string;
  alt?: string;
}) {
  return (
    <Image
      src="/images/tutorial/cooky-and-gingy.webp"
      alt={alt}
      width={size}
      height={size}
      className={className}
      unoptimized
    />
  );
}

export function GuidePortrait({ speaker }: { speaker: GuideSpeaker }) {
  return (
    <span className="tutorial-portrait" data-speaker={speaker.toLowerCase()} aria-hidden="true" />
  );
}
