import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ArrowRight, ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "../utils";

/** One anatomy for the expressive action used by family overview panels. */
export function FamilyPictureAction({ icon: Icon, label, description, showArrow = false, className, type = "button", ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { icon: LucideIcon; label: string; description?: ReactNode; showArrow?: boolean }) {
  return <button type={type} data-ui="family-picture-action" className={cn("family-picture-action", className)} {...props}><span className="family-picture-action-icon"><Icon aria-hidden="true" /></span><span>{label}</span>{description ? <>{" "}<small>{description}</small></> : null}{showArrow ? <ArrowRight className="size-4" aria-hidden="true" /> : null}</button>;
}

/** Toggle semantics shared by connected-story options and child choices. */
export function FamilyChoiceButton({ selected, variant = "connection", children, className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean; variant?: "connection" | "profile" }) {
  return <button type={type} data-ui="family-choice-button" data-variant={variant} aria-pressed={selected} className={cn(variant === "profile" && "flex min-h-11 items-center gap-3 rounded-xl border border-divider p-4 text-left hover:border-primary/30", className)} {...props}>{children}{variant === "connection" ? <ChevronRight aria-hidden="true" /> : null}</button>;
}

/** Keyboard and drag entry share one disabled native control. The caller owns file validation. */
export const FamilyDropzone = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { dragging?: boolean }>(
  ({ dragging = false, className, type = "button", ...props }, ref) => <button ref={ref} type={type} data-ui="family-dropzone" data-dragging={dragging || undefined} className={cn("family-doclocker-dropzone", className)} {...props} />,
);
FamilyDropzone.displayName = "FamilyDropzone";

const navigationClasses = { collapse: "family-sidebar-collapse", backdrop: "family-menu-backdrop", more: "family-mobile-more" };
/** Shell-only controls retain their compact presentation, separate from content buttons. */
export const FamilyNavigationButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant: keyof typeof navigationClasses }>(
  ({ variant, className, type = "button", ...props }, ref) => <button ref={ref} type={type} data-ui="family-navigation-button" data-variant={variant} className={cn(navigationClasses[variant], className)} {...props} />,
);
FamilyNavigationButton.displayName = "FamilyNavigationButton";
