import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export function FamilySurface({ as: Tag = "section", tone = "white", padding = "regular", className, ...props }: HTMLAttributes<HTMLElement> & { as?: "section" | "div" | "article" | "aside"; tone?: "white" | "mint" | "cream"; padding?: "regular" | "compact" | "none" | "inherit" | "upload-frame" | "upload-content" }) {
  return <Tag data-ui="family-surface" data-tone={tone} data-padding={padding} className={cn("family-surface", className)} {...props} />;
}

export function FamilySectionLabel({ children, className, ...props }: HTMLAttributes<HTMLParagraphElement> & { children: ReactNode }) {
  return <p data-ui="family-section-label" className={cn("family-section-label", className)} {...props}>{children}</p>;
}
