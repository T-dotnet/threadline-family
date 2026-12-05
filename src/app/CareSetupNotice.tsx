import { ChevronRight, CircleAlert } from "lucide-react";
import { useId, type Ref } from "react";
import { Button } from "../ui/button";
import { cn } from "../ui/utils";

const pendingItemList = new Intl.ListFormat("en-AU", { style: "long", type: "unit" });

export function CareSetupNotice({ pendingItems, onContinue, triggerRef, className }: { pendingItems: string[]; onContinue(): void; triggerRef?: Ref<HTMLButtonElement>; className?: string }) {
  const descriptionId = useId();
  if (pendingItems.length === 0) return null;

  return <section aria-label="Complete care setup" aria-live="polite" className={cn("mt-5 grid w-full min-w-0 gap-4 rounded-xl bg-warning-light p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center md:w-3/5", className)}>
    <div className="flex min-w-0 items-start gap-3 text-warning"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" /><div className="min-w-0"><p className="text-base font-semibold leading-6">Care setup is incomplete</p><p id={descriptionId} className="mt-1 break-words text-sm leading-5">Needs review: {pendingItemList.format(pendingItems)}.</p></div></div>
    <Button ref={triggerRef} variant="ghost" className="justify-self-start text-warning hover:bg-warning/10 sm:justify-self-end" aria-describedby={descriptionId} aria-haspopup="dialog" onClick={onContinue}>Complete setup<ChevronRight className="size-4" aria-hidden="true" /></Button>
  </section>;
}
