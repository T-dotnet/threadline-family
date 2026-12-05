import type { ReactNode } from "react";

/** Shared local-preview chrome; application routes keep their existing shell. */
export function PreviewToolbar({ title, description, children }: { title?: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return <aside data-ui="preview-toolbar" aria-label="Local preview" className="border-b border-divider bg-primary-light text-sm text-heading">
    <div className="page-container flex min-h-11 flex-wrap items-center gap-x-data-column gap-y-field py-field">
      {title ? <strong className="font-semibold">{title}</strong> : null}
      {description ? <span>{description}</span> : null}
      {children ? <nav aria-label="Local preview destinations" className="flex flex-wrap items-center gap-field">{children}</nav> : null}
    </div>
  </aside>;
}
