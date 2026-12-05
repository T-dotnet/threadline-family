import { forwardRef, useEffect, type HTMLAttributes, type ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";
import { cn } from "./utils";

export function PageContainer({ className, ...props }: HTMLAttributes<HTMLElement>) {
  useEffect(() => { if (window.scrollY) window.scrollTo({ top: 0 }); }, []);
  return <main data-ui="page-container" className={cn("page-container min-w-0 py-6 md:py-8", className)} {...props} />;
}

export function SectionHeading({ presentation = "standard", level = 2, variant = level === 2 ? "section" : "subsection", className, ...props }: HTMLAttributes<HTMLHeadingElement> & { level?: 2 | 3 | 4; variant?: "section" | "subsection"; presentation?: "standard" | "ready" | "tasks" | "overview" }) {
  const Heading = `h${level}` as "h2" | "h3" | "h4";
  return <Heading data-ui="section-heading" data-variant={variant} data-presentation={presentation} className={cn("min-w-0 break-words", className)} {...props} />;
}

export function EmptyState({ title, description, action, icon: Icon = Inbox, compact = false, level = 3, className }: {
  title: string; description: ReactNode; action?: ReactNode; icon?: LucideIcon; compact?: boolean; level?: 2 | 3 | 4; className?: string;
}) {
  return <div data-ui="empty-state" className={cn("grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 border-t border-divider", compact ? "py-5" : "py-8 sm:gap-x-5", className)}>
    <span aria-hidden="true" className={cn("flex shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary", compact ? "size-9" : "size-11")}><Icon className={compact ? "size-4" : "size-5"} strokeWidth={1.75} /></span>
    <div className="min-w-0 self-center">
      <SectionHeading level={level}>{title}</SectionHeading>
      <p className="mt-2 max-w-prose text-sm leading-6 text-text-secondary">{description}</p>
    </div>
    {action ? <div className="col-span-2 mt-5 flex min-w-0 flex-wrap gap-3 sm:col-span-1 sm:col-start-2 sm:mt-4">{action}</div> : null}
  </div>;
}

/** The master content surface. Sections share one divider and have no enclosing box. */
export const Section = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} data-ui="section" className={cn("min-w-0 border-t border-divider", className)} {...props} />,
);
Section.displayName = "Section";

export function SectionHeader({ heading, description, icon, actions, children, className, variant = "section", ...props }: HTMLAttributes<HTMLDivElement> & {
  heading?: ReactNode; description?: ReactNode; icon?: ReactNode; actions?: ReactNode; variant?: "section" | "page" | "embedded" | "divided" | "compact";
}) {
  if (variant === "page") return <><PageHeader title={heading} description={description} actions={actions} level={2} className={className} />{children}</>;
  return <div data-ui="section-header" data-variant={variant} className={cn("min-w-0", className)} {...props}>
    {heading ? <><div className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        {icon ? <span aria-hidden="true" className="mt-1.5 shrink-0 text-primary [&>svg]:size-5">{icon}</span> : null}
        <SectionHeading>{heading}</SectionHeading>
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-3">{actions}</div> : null}
    </div>{description ? <p className={cn("mt-2 max-w-prose text-sm leading-6 text-text-secondary", icon && "ml-8")}>{description}</p> : null}</> : null}
    {children}
  </div>;
}

export function SectionContent({ variant = "section", className, ...props }: HTMLAttributes<HTMLDivElement> & { variant?: "section" | "flush" | "embedded" | "divided" | "auth" }) {
  return <div data-ui="section-content" data-variant={variant} className={cn("min-w-0", className)} {...props} />;
}

/** Use for repeated rows, with separators between siblings rather than individual boxes. */
export const DividerList = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} data-ui="divider-list" className={cn("min-w-0 divide-y divide-divider", className)} {...props} />,
);
DividerList.displayName = "DividerList";

export function Divider({ className, ...props }: HTMLAttributes<HTMLHRElement>) {
  return <hr data-ui="divider" className={cn("m-0 border-0 border-t border-divider", className)} {...props} />;
}

export function PageHeader({ title, description, actions, context, navigation, className, level = 1 }: {
  title: ReactNode; description?: ReactNode; actions?: ReactNode; context?: ReactNode; navigation?: ReactNode; className?: string; level?: 1 | 2;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return <header data-ui="page-header" className={cn("min-w-0 pb-6", className)}><div className="flex min-w-0 flex-wrap items-start justify-between gap-5">
    <div className="min-w-0">{context ? <p className="mb-2 text-sm text-text-secondary">{context}</p> : null}<Heading className="text-balance font-serif text-3xl leading-tight text-heading sm:text-4xl">{title}</Heading>{description ? <div className="mt-3 max-w-prose text-sm leading-6 text-text-secondary">{description}</div> : null}</div>
    {actions ? <div className="flex min-w-0 flex-wrap items-center gap-3">{actions}</div> : null}
  </div>{navigation}</header>;
}
