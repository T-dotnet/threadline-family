import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "./utils";

export function DisclosureRow({ label, summary, children, defaultOpen = false, className }: { label: string; summary: string; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return <div data-ui="disclosure-row" className={cn("border-b border-divider last:border-0", className)}>
    <button type="button" className="flex min-h-[52px] w-full items-center justify-between gap-4 py-3 text-left" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen((current) => !current)}>
      <span className="min-w-0"><span data-ui="disclosure-label" className="block">{label}</span><span className="mt-1 block text-sm text-text-secondary">{summary}</span></span>
      <ChevronDown className={cn("size-3.5 shrink-0 text-heading transition-transform", open && "rotate-180")} aria-hidden="true" />
    </button>
    {open ? <div id={panelId} className="pb-5">{children}</div> : null}
  </div>;
}

