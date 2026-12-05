import { useId, useRef, type ReactNode } from "react";
import { Select } from "./input";
import { cn } from "./utils";

export type SectionNavigationItem<T extends string = string> = { value: T; label: string; href?: string; badge?: ReactNode };

/** Destinations, tabs and steps share a visual contract and retain their own semantics. */
export function SectionNavigation<T extends string>({ label, items, value, onChange, mode = "links", orientation = "horizontal", compactAt, id, panelId, className }: {
  label: string; items: readonly SectionNavigationItem<T>[]; value: T; onChange(value: T): void;
  mode?: "links" | "tabs" | "steps"; orientation?: "horizontal" | "vertical";
  compactAt?: "md" | "lg"; id?: string; panelId?: string; className?: string;
}) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const controls = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const tabs = mode === "tabs";
  function move(key: string) {
    const index = items.findIndex((item) => item.value === value);
    const next = key === "Home" ? items[0] : key === "End" ? items.at(-1)! : items[(index + (["ArrowLeft", "ArrowUp"].includes(key) ? items.length - 1 : 1)) % items.length];
    onChange(next.value); controls.current[next.value]?.focus();
  }
  const Root = tabs ? "div" : "nav";
  return <div data-ui="section-navigation" className={cn("min-w-0", className)}>
    {compactAt ? <label className={cn("block text-sm font-semibold text-heading", compactAt === "md" ? "md:hidden" : "lg:hidden")}>
      {label}<Select className="mt-2 font-normal" value={value} onChange={(event) => onChange(event.target.value as T)}>{items.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select>
    </label> : null}
    <Root role={tabs ? "tablist" : undefined} aria-label={label} aria-orientation={tabs ? orientation : undefined} className={cn(orientation === "vertical" ? "flex flex-col border-y border-divider" : "flex flex-wrap gap-1 border-b border-divider", compactAt === "md" && "hidden md:flex", compactAt === "lg" && "hidden lg:flex")}>
      {items.map((item, index) => {
        const current = item.value === value;
        const classes = cn("inline-flex min-h-11 min-w-0 items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold transition-colors", orientation === "vertical" ? "border-b border-l-2 border-divider last:border-b-0" : "border-b-2", current ? orientation === "vertical" ? "border-l-primary text-link" : "border-primary text-link" : orientation === "vertical" ? "border-l-transparent text-text-secondary hover:bg-primary-light hover:text-heading" : "border-transparent text-text-secondary hover:bg-primary-light hover:text-heading");
        const content = <>{mode === "steps" ? <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full border border-divider text-xs">{index + 1}</span> : null}<span className="min-w-0 break-words">{item.label}</span>{item.badge}</>;
        return mode === "links" && item.href ? <a key={item.value} href={item.href} aria-current={current ? "page" : undefined} className={classes} onClick={(event) => {
          if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onChange(item.value); }
        }}>{content}</a> : <button key={item.value} ref={(element) => { controls.current[item.value] = element; }} type="button" id={`${baseId}-${item.value}`} role={tabs ? "tab" : undefined} aria-selected={tabs ? current : undefined} aria-current={mode === "steps" && current ? "step" : undefined} aria-controls={tabs ? panelId : undefined} tabIndex={tabs ? current ? 0 : -1 : 0} className={classes} onClick={() => onChange(item.value)} onKeyDown={(event) => {
          if (tabs && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) { event.preventDefault(); move(event.key); }
        }}>{content}</button>;
      })}
    </Root>
  </div>;
}
