/* Adapted from Navigator packages/ui/src/button.tsx at commit 692f4468. */
import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes } from "react";
import { cn } from "./utils";

type Variant = "brand" | "primary" | "secondary" | "mint" | "muted" | "outline" | "slate" | "white" | "ghost" | "link" | "danger";

export type ButtonPresentation = "standard" | "questionnaire" | "questionnaire-start" | "caption" | "compact" | "strength-link" | "insight-link" | "strength-add";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  /** Family presentation recipes are owned by the master, never by page selectors. */
  presentation?: ButtonPresentation;
  fullWidth?: boolean;
  isLoading?: boolean;
}

const variants: Record<Variant, string> = {
  brand: "bg-primary text-white hover:bg-heading",
  primary: "bg-primary text-white hover:bg-heading",
  secondary: "border border-divider bg-surface text-heading hover:bg-primary-light",
  mint: "bg-primary-light text-heading hover:bg-primary-light/80",
  muted: "border border-divider bg-workspace-bg text-text-secondary hover:bg-primary-light",
  outline: "border border-divider bg-surface text-heading hover:bg-primary-light",
  slate: "bg-text-primary text-white hover:bg-heading",
  white: "bg-surface text-link hover:bg-workspace-bg",
  ghost: "bg-transparent text-heading hover:bg-primary-light",
  link: "min-h-0 rounded-none bg-transparent p-0 font-normal text-link underline underline-offset-4 hover:no-underline",
  danger: "bg-error text-white hover:opacity-90",
};

function controlClassName(variant: Variant, fullWidth: boolean, className?: string) {
  return cn(
    "inline-flex min-h-11 min-w-0 max-w-full items-center justify-center gap-field rounded-control px-4 py-2 text-sm font-semibold whitespace-normal transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:shrink-0",
    variants[variant], fullWidth && "w-full", className,
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, presentation = "standard", fullWidth = false, isLoading = false, type = "button", children, ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-ui="button"
      data-variant={variant ?? "default"}
      data-presentation={presentation}
      className={controlClassName(variant ?? "brand", fullWidth, className)}
      {...props}
      disabled={isLoading || props.disabled}
      aria-busy={isLoading || props["aria-busy"] || undefined}
    >{isLoading ? <svg className="family-button-spinner size-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity=".25" /><path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg> : null}{children}</button>
  ),
);
Button.displayName = "Button";

/** Navigation actions retain native link behavior and the shared control styling. */
export const ButtonLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant; presentation?: ButtonPresentation; fullWidth?: boolean }>(
  ({ className, variant = "secondary", presentation = "standard", fullWidth = false, ...props }, ref) => <a ref={ref} data-ui="button" data-variant={variant} data-presentation={presentation} className={controlClassName(variant, fullWidth, className)} {...props} />,
);
ButtonLink.displayName = "ButtonLink";
