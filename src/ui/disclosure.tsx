import { forwardRef, type DetailsHTMLAttributes } from "react";
import { cn } from "./utils";

/** Native accordion. The shared summary styles own Story typography and the right chevron. */
export const Disclosure = forwardRef<HTMLDetailsElement, DetailsHTMLAttributes<HTMLDetailsElement>>(
  ({ className, ...props }, ref) => <details ref={ref} data-ui="disclosure" className={cn("min-w-0 border-t border-divider py-4", className)} {...props} />,
);
Disclosure.displayName = "Disclosure";
