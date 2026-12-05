import { useEffect, useId, useRef, type ReactNode } from "react";
import { Select } from "./input";
import { SectionNavigation, type SectionNavigationItem } from "./section-navigation";

export type SideMenuGroup<T extends string> = {
  label: string;
  navigationLabel?: string;
  showLabel?: boolean;
  items: readonly SectionNavigationItem<T>[];
};

/** Settings and record utilities share one responsive navigation template. */
export function SideMenuLayout<T extends string>({ title, groups, value, onChange, contentKey = value, contentLabel, showTitle = true, showGroupLabels = true, children }: {
  title: string;
  groups: readonly SideMenuGroup<T>[];
  value: T;
  onChange(value: T): void;
  contentKey?: string;
  contentLabel?: string;
  showTitle?: boolean;
  showGroupLabels?: boolean;
  children: ReactNode;
}) {
  const selectId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const previousDestination = useRef(contentKey);
  useEffect(() => {
    if (previousDestination.current !== contentKey) {
      const heading = Array.from(contentRef.current?.querySelectorAll<HTMLElement>("h1, h2") ?? []).find((element) => !element.closest("[hidden]"));
      if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
      if (window.scrollY) window.scrollTo({ top: 0 });
    }
    previousDestination.current = contentKey;
  }, [contentKey]);

  return <div data-ui="side-menu-layout" className="side-menu-layout">
    <aside className="side-menu-sidebar" aria-label={`${title} menu`}>
      {showTitle ? <p className="mb-7 hidden font-serif text-2xl text-heading md:block">{title}</p> : null}
      <label className="block text-sm font-semibold text-heading md:hidden" htmlFor={selectId}>{title} section</label>
      <Select id={selectId} className="mt-2 md:hidden" value={value} onChange={(event) => onChange(event.target.value as T)}>
        {groups.map((group) => showGroupLabels ? <optgroup key={group.label} label={group.label}>{group.items.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</optgroup> : group.items.map((item) => <option key={item.value} value={item.value}>{item.label}</option>))}
      </Select>
      <div className="side-menu-navigation hidden space-y-7 md:block">
        {groups.map((group) => <div key={group.label}>
          {showGroupLabels && group.showLabel !== false ? <p className="mb-3 px-3 text-xs font-semibold text-text-secondary">{group.label}</p> : null}
          <SectionNavigation label={group.navigationLabel ?? group.label} orientation="vertical" items={group.items} value={value} onChange={onChange} />
        </div>)}
      </div>
    </aside>
    <div ref={contentRef} className="side-menu-content" role={contentLabel ? "region" : undefined} aria-label={contentLabel}>{children}</div>
  </div>;
}
