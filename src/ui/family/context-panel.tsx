import { useId, type HTMLAttributes, type ReactNode } from "react";
import { FamilySectionLabel, FamilySurface } from "./surface";
import { cn } from "../utils";
import "./context-panel.css";

type PanelVariant = "context" | "picture" | "update" | "summary";
type ContextPanelProps = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  label: string;
  children: ReactNode;
  source?: ReactNode;
  action?: ReactNode;
  description?: ReactNode;
  variant?: PanelVariant;
  compact?: boolean;
  actionPlacement?: "footer" | "aside";
};

function PanelRings({ picture = false }: { picture?: boolean }) {
  return <svg className={picture ? "family-picture-rings" : "family-context-panel-rings"} aria-hidden="true" viewBox="0 0 340 340"><circle cx="170" cy="170" r="64" /><circle cx="170" cy="170" r="112" /><circle cx="170" cy="170" r="160" /></svg>;
}

/** One narrative anatomy with explicit layouts; callers own content and actions. */
export function FamilyContextPanel({ label, children, source, action, description, variant = "context", compact = false, actionPlacement = "footer", className, ...props }: ContextPanelProps) {
  const id = useId();
  if (variant === "summary") return <FamilySurface as="article" padding="inherit" className={cn("family-summary-panel", className)} data-context-variant={variant} aria-labelledby={props["aria-label"] ? undefined : id} {...props}>
    <PanelRings picture /><FamilySectionLabel id={id}>{label}</FamilySectionLabel>
    <p className="family-summary-panel-copy">{children}</p>
    <footer className="family-summary-panel-footer">{source ? <p className="family-picture-source">{source}</p> : null}{action}</footer>
  </FamilySurface>;
  if (variant === "picture" || variant === "update") return <FamilySurface as="section" padding="inherit" className={cn("family-picture", compact && "family-picture-compact", className)} data-context-variant={variant} aria-labelledby={props["aria-label"] ? undefined : id} {...props}>
    <PanelRings picture />
    <div className="family-picture-copy" aria-live={variant === "update" ? "polite" : undefined} aria-atomic={variant === "update" ? true : undefined}>
      <FamilySectionLabel id={id}>{label}</FamilySectionLabel>
      {variant === "picture" ? <blockquote>{children}</blockquote> : <p className="family-update-panel-copy">{children}</p>}
      {description ? <p className="family-update-panel-description">{description}</p> : null}
      {source ? <p className="family-picture-source">{source}</p> : null}
    </div>{action}
  </FamilySurface>;
  return <FamilySurface as="section" padding="inherit" className={cn("family-context-panel", className)} data-context-variant={variant} data-action-placement={actionPlacement} aria-labelledby={props["aria-label"] ? undefined : id} {...props}>
    <PanelRings />
    <div className="family-context-panel-main">
      <FamilySectionLabel id={id}>{label}</FamilySectionLabel>
      <p className="family-context-panel-copy">{children}</p>
      {source ? <div className="family-context-panel-source">{source}</div> : null}
    </div>
    {action ? <div className="family-context-panel-action">{action}</div> : null}
  </FamilySurface>;
}
