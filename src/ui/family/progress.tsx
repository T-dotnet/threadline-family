import { Check } from "lucide-react";
import { cn } from "../utils";

function bounded(value: number, max: number) { return Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0; }

export function FamilyProgressRing({ percent, label, presentation = "standard", className }: { presentation?: "standard" | "questionnaire"; percent: number | null; label: string; className?: string }) {
  const value = bounded(percent ?? 0, 100);
  return <span data-ui="family-progress-ring" data-presentation={presentation} className={cn("family-progress-ring", className)} role="img" aria-label={label}><svg viewBox="0 0 44 44" aria-hidden="true"><circle className="family-progress-ring-track" cx="22" cy="22" r="20" /><circle className="family-progress-ring-value" cx="22" cy="22" r="20" pathLength="100" strokeDasharray={`${value} 100`} /></svg>{value === 100 ? <Check aria-hidden="true" /> : value > 0 ? <span aria-hidden="true">{Math.round(value)}%</span> : null}</span>;
}

export function FamilyProgressBar({ value, max = 100, label, valueText, presentation = "standard", className }: { presentation?: "standard" | "preparation" | "overview"; value: number; max?: number; label: string; valueText?: string; className?: string }) {
  const limit = Number.isFinite(max) && max > 0 ? max : 1;
  const current = bounded(value, limit);
  return <div data-ui="family-progress-bar" data-presentation={presentation} className={cn("family-progress-bar", className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={current} aria-valuetext={valueText}><span style={{ width: `${current / limit * 100}%` }} /></div>;
}
