import type { HTMLAttributes } from "react";
import { cn } from "./utils";

export function RecordHeading({ level = 3, variant = "record", className, ...props }: HTMLAttributes<HTMLHeadingElement> & { level?: 3 | 4 | 5; variant?: "record" | "domain" }) {
  const Heading = `h${level}` as "h3" | "h4" | "h5";
  return <Heading data-ui="record-heading" data-variant={variant} className={cn("min-w-0 break-words first-letter:uppercase", className)} {...props} />;
}

export function RecordMetadata({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-ui="record-metadata" className={cn("flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-xs font-normal leading-[1.5] text-text-secondary", className)} {...props} />;
}

export function RecordText({ as: Element = "p", variant = "body", className, ...props }: HTMLAttributes<HTMLElement> & { as?: "p" | "div" | "span"; variant?: "body" | "metric" }) {
  return <Element data-ui="record-text" data-variant={variant} className={cn("min-w-0 whitespace-pre-wrap break-words", className)} {...props} />;
}
