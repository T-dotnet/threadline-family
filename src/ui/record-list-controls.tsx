import { Search } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Input, Select } from "./input";

export function RecordListControls({ children, layout = "grid" }: { children: ReactNode; layout?: "grid" | "toolbar" }) {
  if (layout === "toolbar") return <div className="@container mt-5 min-w-0 border-y border-divider py-5"><div className="grid min-w-0 items-end gap-4 @min-[32rem]:grid-cols-2 @min-[48rem]:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.2fr)]">{children}</div></div>;
  return <div className="mt-5 grid min-w-0 gap-4 border-y border-divider py-5 sm:grid-cols-2">{children}</div>;
}

export function RecordFilterField({ label, value, onChange, options }: {
  label: string; value: string; onChange(value: string): void;
  options: readonly { value: string; label: string }[];
}) {
  return <label className="block min-w-0 text-sm font-normal text-heading">{label}
    <Select className="mt-2 block" value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </Select>
  </label>;
}

export function RecordSearchField({ label, placeholder, value, onChange, inputRef }: {
  label: string; placeholder: string; value: string; onChange(value: string): void; inputRef?: Ref<HTMLInputElement>;
}) {
  return <label className="block min-w-0 text-sm font-normal text-heading">{label}
    <span className="relative mt-2 block">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
      <Input ref={inputRef} type="search" className="pl-10 font-normal" placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
    </span>
  </label>;
}
