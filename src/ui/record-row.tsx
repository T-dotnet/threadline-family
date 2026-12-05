import { useId, type HTMLAttributes, type ReactNode } from "react";
import { RecordHeading, RecordMetadata, RecordText } from "./record-content";
import { cn } from "./utils";
import "./record-row.css";

export interface RecordRowProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  as?: "article" | "div";
  title: ReactNode;
  headingLevel?: 3 | 4 | 5;
  headingVariant?: "record" | "domain";
  titleId?: string;
  metadata?: ReactNode;
  description?: ReactNode;
  leading?: ReactNode;
  leadingKind?: "icon" | "label" | "date" | "custom";
  eyebrow?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  /** Short disclosure/status controls may stay beside the heading on narrow rows. */
  actionsPlacement?: "responsive" | "inline";
  details?: ReactNode;
  density?: "regular" | "compact" | "flush";
}

/** Shared record hierarchy and responsive layout. Callers retain data and interactions. */
export function RecordRow({ as: Element = "article", title, headingLevel = 3, headingVariant = "record", titleId, metadata, description, leading, leadingKind = "custom", eyebrow, badge, actions, actionsPlacement = "responsive", details, density = "regular", children, className, ...props }: RecordRowProps) {
  const id = useId();
  const headingId = titleId ?? `${id}-title`;
  return <Element data-ui="record-row" data-density={density} data-leading={leading ? leadingKind : "none"} data-actions={actions ? "true" : "false"} data-actions-placement={actionsPlacement} aria-labelledby={Element === "article" ? headingId : undefined} className={cn("min-w-0", className)} {...props}>
    <div data-ui="record-row-layout">
      {leading ? <div data-ui="record-row-leading">{leading}</div> : null}
      <div data-ui="record-row-main">
        <header data-ui="record-row-header">
          {eyebrow ? <div data-ui="record-row-eyebrow">{eyebrow}</div> : null}
          <div data-ui="record-row-title"><RecordHeading id={headingId} level={headingLevel} variant={headingVariant}>{title}</RecordHeading>{badge}</div>
          {metadata ? <RecordMetadata data-slot="record-row-metadata">{metadata}</RecordMetadata> : null}
        </header>
        {description || children ? <div data-ui="record-row-content">{description ? <RecordText data-slot="record-row-description">{description}</RecordText> : null}{children}</div> : null}
      </div>
      {actions ? <div data-ui="record-row-actions">{actions}</div> : null}
      {details ? <div data-ui="record-row-details">{details}</div> : null}
    </div>
  </Element>;
}
