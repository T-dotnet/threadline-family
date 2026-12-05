import { ChevronDown } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent } from "react";
import { createPortal } from "react-dom";
import { Button, type ButtonProps } from "./button";

export function ActionMenu({ label, actions, variant = "secondary", alignToContainer = false, disabled = false }: { label: string; actions: { label: string; onSelect(): void; destructive?: boolean }[]; variant?: ButtonProps["variant"]; alignToContainer?: boolean; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const id = useId();
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const bounds = trigger.current?.getBoundingClientRect();
      if (!bounds) return;
      const margin = 16;
      const gap = 8;
      const width = Math.min(256, window.innerWidth - margin * 2);
      const below = Math.max(0, window.innerHeight - bounds.bottom - gap - margin);
      const above = Math.max(0, bounds.top - gap - margin);
      const upwards = below < 200 && above > below;
      setPosition({
        left: Math.max(margin, Math.min(alignToContainer ? bounds.left : bounds.right - width, window.innerWidth - margin - width)),
        ...(upwards ? { bottom: window.innerHeight - bounds.top + gap } : { top: bounds.bottom + gap }),
        width,
        maxHeight: Math.min(window.innerHeight * 0.65, upwards ? above : below),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, alignToContainer]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node) && !menu.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape, true); };
  }, [open]);
  function closeOnBlur(event: FocusEvent<HTMLDivElement>) {
    if (!root.current?.contains(event.relatedTarget as Node | null) && !menu.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
  }
  return <div ref={root} className="relative min-w-0 max-w-full" onBlur={closeOnBlur}>
    <Button ref={trigger} variant={variant} disabled={disabled} aria-expanded={open && !disabled} aria-controls={id} onClick={() => setOpen((value) => !value)} onKeyDown={(event) => { if (open && (event.key === "ArrowDown" || (event.key === "Tab" && !event.shiftKey))) { event.preventDefault(); menu.current?.querySelector<HTMLButtonElement>("button")?.focus(); } }}>{label}<ChevronDown className="h-4 w-4" aria-hidden="true" /></Button>
    {open && !disabled ? createPortal(<div ref={menu} id={id} role="group" aria-label={`${label} actions`} onBlur={closeOnBlur} style={{ ...position, visibility: position ? "visible" : "hidden" }} className="fixed z-50 overflow-y-auto overscroll-contain rounded-xl border border-divider bg-surface p-2 shadow-dropdown">
      {actions.map((action) => <button key={action.label} type="button" disabled={disabled} className={`block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm ${action.destructive ? "mt-1 border-t border-divider text-error hover:bg-error-light" : "text-heading hover:bg-primary-light"}`} onClick={() => { if (disabled) return; trigger.current?.focus(); setOpen(false); action.onSelect(); }}>{action.label}</button>)}
    </div>, root.current?.closest('[role="dialog"]') ?? document.body) : null}
  </div>;
}
