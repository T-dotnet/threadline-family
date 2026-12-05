import { familyPriorities } from "../domain/family-priorities";
import { Disclosure } from "../ui/disclosure";
import { Check, Pause, Play, Plus, Square, Target } from "lucide-react";
import { useId, useMemo, useState, type FormEvent } from "react";
import { displayGoalProgress, effectiveGoalStatus, type GoalProgressDisplay } from "../domain/thread-chapters";
import type { PersonalisedGoal } from "../domain/model";
import { localCalendarDate } from "../domain/calendar-date";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { EmptyState, Section, SectionContent, SectionHeader, SectionHeading } from "../ui/section";
import { RecordRow } from "../ui/record-row";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { Input, Textarea, Radio, Select } from "../ui/input";
import { FormField } from "../ui/form";
import { ModalActions } from "../ui/modal";
import { useDemo } from "./use-demo";

export function GoalExperience({ patientId, compact = false, allowCreate = true, readOnly = false, onCreate, onUpdate, onStatus, onViewAll, appearance = "divider" }: { patientId: string; compact?: boolean; allowCreate?: boolean; readOnly?: boolean; onCreate?(): void; onUpdate?(goalId: string): void; onStatus?(goalId: string): void; onViewAll?(): void; appearance?: "card" | "divider" | "overview" }) {
  const demo = useDemo();
  const { state } = demo;
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState(!compact);
  const priorities = familyPriorities(state, patientId);
  const goals = priorities.goals.map((item) => item.goal);
  const active = priorities.goals.filter((item) => ["active", "paused"].includes(item.status)).map((item) => item.goal);
  const earlier = priorities.goals.filter((item) => ["achieved", "closed"].includes(item.status)).map((item) => item.goal);
  const overview = appearance === "overview";
  const divider = appearance === "divider" || overview;
  const goalAppearance = appearance === "card" ? "card" : "divider";
  const canCreate = allowCreate && (!readOnly || Boolean(onCreate));
  function beginGoal() { if (readOnly) onCreate?.(); else { setExpanded(true); setCreating(true); } }
  const emptyGoalAction = onViewAll ? <Button onClick={onViewAll}>Set a goal</Button> : canCreate ? <Button onClick={beginGoal}><Plus className="size-4" aria-hidden="true" />Set a goal</Button> : undefined;
  const emptyGoals = <EmptyState compact className="border-t-0 pt-0" icon={Target} title="No current goals are recorded." description={earlier.length ? "Earlier goals are kept below. Set a new goal when there is something else to work towards." : "Start with something that matters to the child and family. Keep each update alongside the goal."} action={emptyGoalAction} />;
  const createAction = canCreate && expanded && active.length > 0 ? <Button variant="ghost" onClick={() => readOnly ? onCreate?.() : setCreating((value) => !value)}><Plus className="h-4 w-4" />Set a goal</Button> : null;
  const Container = divider ? "section" : Section;
  return <Container className={divider ? "min-w-0 border-t border-divider pt-6" : compact ? "shadow-none" : undefined}>
    <SectionHeader variant={divider ? "embedded" : "section"}>{overview ? <><div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><SectionHeading>Goals</SectionHeading>{!expanded && goals.length ? <Button variant="ghost" className="-mr-3" aria-label={`View all goals and updates (${goals.length})`} onClick={() => onViewAll ? onViewAll() : setExpanded(true)}>All goals ({goals.length})</Button> : createAction}</div></> : <div className="flex items-center justify-between gap-3"><div><SectionHeading>Goals</SectionHeading><p className="mt-1 text-sm text-text-secondary">What matters, with every update kept in context.</p></div>{createAction}</div>}</SectionHeader>
    <SectionContent variant={divider ? "flush" : "section"}>
      {!expanded ? <>{active.length ? <ul className="divide-y divide-divider">{active.slice(0, 3).map((goal) => { const progress = priorities.goals.find((item) => item.goal.id === goal.id)?.progress ?? null; return overview ? <OverviewGoalSummary key={goal.id} goal={goal} progress={progress} /> : <li key={goal.id}><RecordRow as="div" density="compact" title={goal.title} metadata={progress ? `${progress.primary} · ${formatDate(progress.observedOn)}` : "No updates yet."} description={progress?.note && progress.note !== progress.primary ? progress.note : undefined} /></li>; })}</ul> : emptyGoals}{goals.length && !overview ? <Button className="mt-4" variant="ghost" onClick={() => onViewAll ? onViewAll() : setExpanded(true)}>{`View all goals and updates (${goals.length})`}</Button> : null}</> : <>
      {creating ? <GoalCreate patientId={patientId} onDone={() => setCreating(false)} /> : null}
      {active.length ? <div className="space-y-4">{active.map((goal) => <GoalCard key={goal.id} goal={goal} readOnly={readOnly} appearance={goalAppearance} onUpdate={() => onUpdate?.(goal.id)} onStatus={() => onStatus?.(goal.id)} />)}</div> : creating ? null : emptyGoals}
      {earlier.length ? <Disclosure className="mt-5 border-t border-divider pt-4"><summary>Earlier goals ({earlier.length})</summary><div className="mt-4 space-y-3">{earlier.map((goal) => <GoalCard key={goal.id} goal={goal} readOnly={readOnly} appearance={goalAppearance} onUpdate={() => onUpdate?.(goal.id)} onStatus={() => onStatus?.(goal.id)} />)}</div></Disclosure> : null}
      <p className="mt-4 text-xs text-text-secondary">Progress is descriptive. It does not prove that a treatment caused a change.</p>
      </>}
    </SectionContent>
  </Container>;
}

function OverviewGoalSummary({ goal, progress }: { goal: PersonalisedGoal; progress: GoalProgressDisplay | null }) {
  return <li className="min-w-0"><RecordRow as="div" density="compact" title={goal.title}>
    {progress ? <LabelValueList columns={1} layout="inline">
      <LabelValue label="Latest update">{progress.primary}</LabelValue>
      <LabelValue label="Recorded"><time dateTime={progress.observedOn}>{formatDate(progress.observedOn)}</time></LabelValue>
      {progress.note && progress.note !== progress.primary ? <LabelValue label="Note" className="flex-1 basis-64">{progress.note}</LabelValue> : null}
    </LabelValueList> : <p className="mt-2 text-sm leading-6 text-text-secondary">No updates yet.</p>}
  </RecordRow></li>;
}

function GoalCard({ goal, readOnly = false, onUpdate, onStatus, appearance = "divider" }: { goal: PersonalisedGoal; readOnly?: boolean; onUpdate?(): void; onStatus?(): void; appearance?: "card" | "divider" }) {
  const demo = useDemo();
  const { state } = demo;
  const [showUpdate, setShowUpdate] = useState(false);
  const [busy, setBusy] = useState(false);
  const status = effectiveGoalStatus(state, goal);
  const updates = useMemo(() => state.goalProgress.filter((item) => item.goalId === goal.id).sort((a, b) => b.observedOn.localeCompare(a.observedOn)), [state.goalProgress, goal.id]);
  const visible = updates.slice(0, 2);
  async function transition(next: PersonalisedGoal["status"], reason: string) {
    setBusy(true);
    try { await demo.transitionGoalStatus(goal.id, next, reason); } finally { setBusy(false); }
  }
  return <article className={`${appearance === "divider" ? "border-b border-divider pb-5 last:border-0 last:pb-0" : "divider-row py-4"} ${status === "paused" ? "opacity-70" : ""}`}>
    <RecordRow as="div" density="compact" title={goal.title} description={goal.description || undefined} metadata={<><Badge tone={status === "active" || status === "achieved" ? "success" : "neutral"} className="capitalize">{status}</Badge><span>·</span><Badge tone="info" className="capitalize">{goal.ownerType.replaceAll("_", " ")}</Badge>{goal.targetDate ? <span>· target {formatDate(goal.targetDate)}</span> : null}</>} actions={<Button variant="ghost" onClick={() => readOnly ? onUpdate?.() : setShowUpdate((value) => !value)}>Update goal</Button>} />
    {visible.length ? <ol className="mt-4 space-y-3">{visible.map((progress) => { const item = displayGoalProgress(goal, progress, progress.sourceKind === "family_entry" ? "Family" : "Clinician"); return <li key={progress.id} className="border-l border-divider pl-3"><p className="font-semibold text-heading">{item.primary}</p>{item.note && item.note !== item.primary ? <p className="mt-1 text-sm text-text-secondary">{item.note}</p> : null}<p className="mt-1 text-xs text-text-secondary">{formatDate(item.observedOn)} · {item.author}</p></li>; })}</ol> : <EmptyState compact level={4} className="mt-3 border-t-0" icon={Target} title="No updates yet" description="Add a dated update when there is something to record about this goal." />}
    {updates.length > 2 ? <Disclosure className="mt-3"><summary>{updates.length - 2} earlier updates</summary><ol className="mt-3 space-y-3">{updates.slice(2).map((progress) => { const item = displayGoalProgress(goal, progress, progress.sourceKind === "family_entry" ? "Family" : "Clinician"); return <li key={progress.id} className="text-sm"><strong>{item.primary}</strong>{item.note && item.note !== item.primary ? <p className="mt-1 text-text-secondary">{item.note}</p> : null}<p className="mt-1 text-xs text-text-secondary">{formatDate(item.observedOn)} · {item.author}</p></li>; })}</ol></Disclosure> : null}
    {showUpdate && !readOnly ? <GoalUpdate goal={goal} onDone={() => setShowUpdate(false)} /> : null}
    {readOnly ? <Button className="mt-4" variant="ghost" onClick={onStatus}>Change goal status</Button> : <Disclosure className="mt-4 border-t border-divider pt-3"><summary>Goal status</summary><div className="mt-3 flex flex-wrap gap-2">{status === "active" ? <><Button variant="ghost" disabled={busy} onClick={() => void transition("achieved", "Marked as achieved") }><Check className="h-4 w-4" />Mark as achieved</Button><Button variant="ghost" disabled={busy} onClick={() => void transition("paused", "Paused for now") }><Pause className="h-4 w-4" />Pause for now</Button><Button variant="ghost" disabled={busy} onClick={() => void transition("closed", "Stopped tracking") }><Square className="h-4 w-4" />Stop tracking</Button></> : <Button variant="ghost" disabled={busy} onClick={() => void transition("active", status === "paused" ? "Resumed" : "Restarted") }><Play className="h-4 w-4" />{status === "paused" ? "Resume" : "Restart"}</Button>}</div><p className="mt-2 text-xs text-text-secondary">Changing status keeps the original goal and every update.</p></Disclosure>}
  </article>;
}

export function GoalCreate({ patientId, onDone, onBusyChange, embedded = false }: { patientId: string; onDone(): void; onBusyChange?(busy: boolean): void; embedded?: boolean }) {
  const demo = useDemo();
  const formId = useId();
  const [type, setType] = useState<"qualitative" | "numeric" | "milestone">("qualitative");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget; const data = new FormData(form);
    setBusy(true); onBusyChange?.(true);
    try {
      await demo.createPersonalisedGoal({ patientId, title: String(data.get("title")), description: String(data.get("description")), measurementType: type, unit: type === "numeric" ? String(data.get("unit")) : "", targetDate: String(data.get("targetDate")) || null });
      form.reset(); onDone();
    } catch (error) { setNotice(`We could not confirm the save. Your entry is still here. ${error instanceof Error ? error.message : "Refresh the record before trying again."}`); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  return <form id={formId} onSubmit={submit} className="flex flex-col gap-5"><fieldset disabled={busy} className="space-y-5">
    {!embedded ? <h3 className="font-semibold text-heading">Set a goal</h3> : null}
    <FormField label="Goal" required><Input name="title" required maxLength={160} /></FormField>
    <FormField label="What would make a difference?"><Textarea name="description" /></FormField>
    <fieldset><legend className="text-sm font-semibold text-heading">How would you like to keep track?</legend><div className="mt-2 grid gap-3 sm:grid-cols-3">{([['qualitative','In our own words'],['numeric','With a number'],['milestone','A milestone']] as const).map(([value,label]) => <label key={value} className="flex min-h-11 items-center gap-2 rounded-xl border border-field bg-surface p-3 text-sm"><Radio  name="type" checked={type === value} onChange={() => setType(value)} />{label}</label>)}</div></fieldset>
    {type === "numeric" ? <FormField label="What will you count or measure?" required><Input name="unit" required placeholder="For example, mornings" /></FormField> : null}
    <FormField label="Target date"><Input name="targetDate" type="date" /></FormField>
    <ModalActions busy={busy} onCancel={!embedded ? onDone : undefined}><Button type="submit" form={formId} disabled={busy}>{busy ? "Saving..." : "Save goal"}</Button></ModalActions>
    {notice ? <p role="alert" className="text-sm text-error">{notice}</p> : null}
  </fieldset></form>;
}

export function GoalUpdate({ goal, onDone, onBusyChange, embedded = false }: { goal: PersonalisedGoal; onDone(): void; onBusyChange?(busy: boolean): void; embedded?: boolean }) {
  const demo = useDemo();
  const formId = useId();
  const numeric = ["numeric", "count", "frequency", "duration"].includes(goal.measurementType);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || !event.currentTarget.reportValidity()) return; const form = event.currentTarget; const data = new FormData(form); setBusy(true); onBusyChange?.(true);
    const note = String(data.get("note") ?? "").trim();
    const raw = String(data.get("value") ?? "");
    try {
      await demo.recordGoalProgress({ goalId: goal.id, observedOn: String(data.get("observedOn")), value: numeric ? { kind: "numeric", value: Number(raw) } : { kind: "qualitative", text: note }, note });
      const nextStatus = String(data.get("status") ?? "");
      if (nextStatus && nextStatus !== effectiveGoalStatus(demo.state, goal)) {
        try { await demo.transitionGoalStatus(goal.id, nextStatus as PersonalisedGoal["status"], "Status changed with a goal update"); }
        catch { form.reset(); setNotice("Your progress update was saved, but the status could not be changed. Change the status from goal history."); return; }
      }
      form.reset(); onDone();
    } catch (error) { setNotice(`We could not confirm the save. Your entry is still here. ${error instanceof Error ? error.message : "Try refreshing the record before submitting again."}`); } finally { setBusy(false); onBusyChange?.(false); }
  }
  return <form id={formId} onSubmit={submit}><fieldset disabled={busy} className="space-y-5">
    <FormField label="Observation date" required><Input name="observedOn" type="date" defaultValue={localCalendarDate()} required /></FormField>
    {numeric ? <FormField label={`Value${goal.unit ? ` (${goal.unit})` : ""}`} required><Input name="value" type="number" inputMode="decimal" step="any" required /></FormField> : null}
    <FormField label={numeric ? "Note" : "What changed?"} required={!numeric}><Textarea name="note" required={!numeric} /></FormField>
    <FormField label="Status update"><Select name="status" defaultValue=""><option value="">Keep current status</option><option value="active">In progress</option><option value="paused">Paused</option><option value="achieved">Achieved</option><option value="closed">Stopped tracking</option></Select></FormField>
    <ModalActions busy={busy} onCancel={!embedded ? onDone : undefined}><Button type="submit" form={formId} disabled={busy}>{busy ? "Saving..." : "Save update"}</Button></ModalActions>
    {notice ? <p role="alert" className="text-sm text-error">{notice}</p> : null}
  </fieldset></form>;
}

function formatDate(value: string) { return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }); }
