import type { HTMLAttributes, ReactNode } from "react";
import { RecordText } from "./record-timeline";
import { cn } from "./utils";

/** A read-only label and value, grouped inside a parent definition list. */
export function LabelValue({ label, children, detail, actions, variant = "default", className }: {
  label: ReactNode; children: ReactNode; detail?: ReactNode; actions?: ReactNode;
  variant?: "default" | "metric"; className?: string;
}) {
  return <div data-ui="label-value" data-variant={variant} className={cn("flex min-w-0 flex-col gap-label-value", className)}>
    <dt className="ui-data-label">{label}</dt>
    <dd className="min-w-0">
      <RecordText as="div" variant={variant === "metric" ? "metric" : "body"}>{children}</RecordText>
      {detail ? <div data-ui="label-value-detail" className="mt-label-value text-xs leading-5 text-text-secondary">{detail}</div> : null}
      {actions ? <div className="mt-field flex flex-wrap items-center gap-action">{actions}</div> : null}
    </dd>
  </div>;
}

/** Ordinary data pairs share their row/column rhythm at every destination. */
export function LabelValueList({ columns = 2, layout = "grid", collapse = true, className, ...props }: HTMLAttributes<HTMLDListElement> & {
  columns?: 1 | 2 | 3 | 4; layout?: "grid" | "inline"; collapse?: boolean;
}) {
  const grid = collapse
    ? { 1: "grid-cols-1", 2: "grid-cols-1 sm:grid-cols-2", 3: "grid-cols-1 sm:grid-cols-3", 4: "grid-cols-2 xl:grid-cols-4" }
    : { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };
  return <dl data-ui="label-value-list" className={cn("min-w-0 gap-x-data-column gap-y-data-row", layout === "inline" ? "flex flex-wrap" : `grid ${grid[columns]}`, className)} {...props} />;
}
