import type { HTMLAttributes } from "react";
import { cn } from "./utils";

type Tone = "neutral" | "success" | "warning" | "info" | "error";
export type BadgeTone = Tone;
const tones: Record<Tone, string> = {
  neutral: "bg-workspace-bg text-text-secondary",
  success: "bg-success-light text-success",
  warning: "bg-warning-light text-warning",
  info: "bg-info-light text-info",
  error: "bg-error-light text-error",
};

export function Badge({ className, tone = "neutral", ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span data-ui="badge" data-tone={tone} className={cn("inline-flex min-w-0 max-w-full items-center whitespace-normal rounded-full px-2.5 py-1 text-xs font-semibold [overflow-wrap:anywhere]", tones[tone], className)} {...props} />;
}
