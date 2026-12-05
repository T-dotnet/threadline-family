import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes } from "react";
import { cn } from "../utils";

type IconProps = { label: string; hasBadge?: boolean };
export const FamilyIconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & IconProps>(
  ({ label, hasBadge = false, className, children, type = "button", ...props }, ref) => <button ref={ref} type={type} data-ui="family-icon-button" aria-label={label} className={cn("family-icon-button", className)} {...props}>{children}{hasBadge ? <span className="family-notification-dot" aria-hidden="true" /> : null}</button>,
);
FamilyIconButton.displayName = "FamilyIconButton";

export const FamilyIconLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & IconProps>(
  ({ label, hasBadge = false, className, children, ...props }, ref) => <a ref={ref} data-ui="family-icon-button" aria-label={label} className={cn("family-icon-button", className)} {...props}>{children}{hasBadge ? <span className="family-notification-dot" aria-hidden="true" /> : null}</a>,
);
FamilyIconLink.displayName = "FamilyIconLink";
