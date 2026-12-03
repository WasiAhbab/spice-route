import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import "../styles/workspace-intro.css";

export function WorkspaceIntro({
  title,
  description,
  icon: Icon,
  tone,
  children,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  tone: "spice" | "garden" | "clay";
  children?: ReactNode;
}) {
  return (
    <header
      className={`workspace-intro${tone === "spice" ? " spice-banner" : ""}`}
      data-tone={tone}
      data-motion="enter"
    >
      <div className="workspace-intro-copy">
        <span className="workspace-intro-icon">
          <Icon size={24} strokeWidth={1.65} aria-hidden="true" />
        </span>
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      {children && <div className="workspace-intro-actions">{children}</div>}
    </header>
  );
}
