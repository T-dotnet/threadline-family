import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode, type Ref } from "react";
import { cn } from "./utils";

export function DisclosureTrigger({ label, accessibleLabel, expanded, panelId, onToggle, triggerRef }: {
  label: string;
  accessibleLabel?: string;
  expanded: boolean;
  panelId: string;
  onToggle(): void;
  triggerRef?: Ref<HTMLButtonElement>;
}) {
  return <button data-ui="disclosure-trigger" ref={triggerRef} type="button" aria-label={accessibleLabel} aria-expanded={expanded} aria-controls={expanded ? panelId : undefined} onClick={onToggle} className="inline-flex min-h-11 items-center gap-1.5 rounded text-sm font-normal text-link hover:underline">
    {label}<ChevronDown className={`size-3.5 ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
  </button>;
}

export function InlineDisclosure({ label, accessibleLabel, children, className }: { label: string; accessibleLabel?: string; children: ReactNode; className?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <div data-ui="inline-disclosure" className={cn("mt-2 min-w-0 text-sm", open && "w-full", className)}>
    <DisclosureTrigger label={label} accessibleLabel={accessibleLabel} expanded={open} panelId={id} onToggle={() => setOpen((current) => !current)} />
    {open ? <div id={id} role="region" aria-label={accessibleLabel ?? label} className="mt-5 border-t border-divider pt-4 text-sm">{children}</div> : null}
  </div>;
}
