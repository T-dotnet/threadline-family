import { useCallback, useState, type ReactNode } from "react";
import { Button } from "./button";
import { cn } from "./utils";

export type SaveState = "idle" | "saving" | "saved" | "error" | "pending" | "unconfirmed";
export type FeedbackTone = "success" | "info" | "warning" | "error";

export function FeedbackNotice({ children, tone = "info", onRetry, className }: { children?: ReactNode; tone?: FeedbackTone; onRetry?(): void; className?: string }) {
  if (!children) return null;
  return <div data-ui="feedback" role={tone === "error" ? "alert" : "status"} className={cn("mt-3 min-w-0 rounded-xl p-3 text-sm leading-6", tone === "error" ? "bg-error-light text-error" : tone === "warning" ? "bg-warning-light text-warning" : tone === "success" ? "bg-success-light text-success" : "bg-info-light text-info", className)}>
    <span>{children}</span>{onRetry ? <Button type="button" variant="ghost" className="ml-2" onClick={onRetry}>Try again</Button> : null}
  </div>;
}

export function useFeedback() {
  const [notice, setValue] = useState<string | null>(null);
  const [kind, setKind] = useState<FeedbackTone>("success");
  const setNotice = useCallback((value: string | null) => { setKind("success"); setValue(value); }, []);
  const setError = useCallback((value: string | null) => { setKind("error"); setValue(value); }, []);
  return { notice, kind, setNotice, setError };
}

export function SaveFeedback({ state, savedWhere, error, onRetry }: { state: SaveState; savedWhere?: string; error?: string; onRetry?(): void }) {
  if (state === "idle") return null;
  const text = state === "saving" ? "Saving..."
    : state === "saved" ? `Saved${savedWhere ? ` to ${savedWhere}` : ""}.`
      : state === "pending" ? "Pending."
      : state === "unconfirmed" ? "The save could not be confirmed. Your input is still here. Check the refreshed record before trying again."
        : `Not saved${error ? `: ${error}` : "."}`;
  return <FeedbackNotice tone={state === "error" || state === "unconfirmed" ? "error" : state === "saved" ? "success" : "info"} onRetry={state === "error" ? onRetry : undefined}>{text}</FeedbackNotice>;
}

