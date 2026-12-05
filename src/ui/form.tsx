import { cloneElement, useId, type HTMLAttributes, type ReactElement, type ReactNode } from "react";
import { cn } from "./utils";

/** A visible label and requirement marker shared by every editing dialog. */
export function FormField({ label, required = false, children, className }: {
  label: ReactNode; required?: boolean; children: ReactElement<{ id?: string }>; className?: string;
}) {
  const id = useId();
  const controlId = children.props.id ?? id;
  return <div className={cn("form-field min-w-0 text-sm font-semibold text-heading", className)}>
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1"><label htmlFor={controlId}>{label}</label><span aria-hidden="true" className="text-xs font-normal text-text-secondary">{required ? "Required" : "Optional"}</span></div>
    {cloneElement(children, { id: controlId })}
  </div>;
}

export function FormIntro({ children = "Fields marked Required must be completed.", className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("max-w-prose text-sm leading-6 text-text-secondary", className)} {...props}>{children}</p>;
}

/** Primary action first; alternatives follow in the same place at every size. */
export function FormActions({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("form-actions flex flex-col items-stretch gap-action pt-field sm:flex-row sm:flex-wrap sm:items-center", className)} {...props} />;
}
