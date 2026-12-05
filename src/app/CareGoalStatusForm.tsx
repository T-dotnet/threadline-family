import { Select } from "../ui/input";
import { useId, useState, type FormEvent } from "react";
import type { PersonalisedGoal } from "../domain/model";
import { effectiveGoalStatus } from "../domain/thread-chapters";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { FormField } from "../ui/form";
import { ModalActions } from "../ui/modal";
import { useDemo } from "./use-demo";

export function CareGoalStatusForm({ goal, onBusyChange, onSaved }: { goal: PersonalisedGoal; onBusyChange(busy: boolean): void; onSaved(): void }) {
  const demo = useDemo();
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const status = effectiveGoalStatus(demo.state, goal);
  const choices = status === "active" ? [["achieved", "Mark as achieved", "Marked as achieved"], ["paused", "Pause for now", "Paused for now"], ["closed", "Stop tracking", "Stopped tracking"]] : [["active", status === "paused" ? "Resume" : "Restart", status === "paused" ? "Resumed" : "Restarted"]];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const selected = choices.find((item) => item[0] === new FormData(form).get("status"));
    if (!selected) return;
    setBusy(true); onBusyChange(true);
    try { await demo.transitionGoalStatus(goal.id, selected[0] as PersonalisedGoal["status"], selected[2]); form.reset(); onSaved(); }
    catch (error) { setNotice(`We could not confirm the change. ${error instanceof Error ? error.message : "Refresh the record before trying again."}`); }
    finally { setBusy(false); onBusyChange(false); }
  }
  return <form id={formId} onSubmit={submit}><fieldset disabled={busy} className="flex flex-col gap-5"><p className="font-semibold text-heading">{goal.title}</p><p className="flex flex-wrap items-center gap-2 text-sm text-text-secondary">Current status: <Badge tone={status === "active" || status === "achieved" ? "success" : "neutral"} className="capitalize">{status}</Badge></p><FormField label="Change status" required><Select name="status" required defaultValue=""><option value="">Choose a change</option>{choices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></FormField><p className="text-sm text-text-secondary">Changing status keeps the original goal and every update.</p><ModalActions busy={busy}><Button type="submit" form={formId} disabled={busy}>{busy ? "Saving..." : "Save status"}</Button></ModalActions>{notice ? <p role="alert" className="text-sm text-error">{notice}</p> : null}</fieldset></form>;
}
