import { DividerList } from "../ui/section";
import { Disclosure } from "../ui/disclosure";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { SlidersHorizontal } from "lucide-react";
import { applicableInformationGaps } from "../domain/thread-chapters";
import { pendingCareSetupItems } from "../domain/care-setup";
import { displayDate } from "../domain/longitudinal";
import { sentenceLabel } from "../domain/story";
import { Button } from "../ui/button";
import { Badge, type BadgeTone } from "../ui/badge";
import { Modal, ModalActions } from "../ui/modal";
import { RecordFilterField } from "../ui/record-list-controls";
import { type CareSection } from "./app-navigation";
import { CareRecordForm, careRecordTitles, type CareRecordEntry } from "./CareRecordForm";
import { CareParticipationForm, type CareParticipationEntry } from "./CareParticipationForm";
import { CareGoalStatusForm } from "./CareGoalStatusForm";
import { CareEventHistory } from "./CareEventHistory";
import { GoalCreate, GoalUpdate } from "./GoalExperience";
import { ChildParticipationPanel, SleepMonitoringPanel } from "./GoalD2Panels";
import { LongitudinalCare } from "./LongitudinalPanels";
import { MeasurementPlanPanel } from "./MeasurementPlanPanel";
import { useDemo } from "./use-demo";
import { careRecordTopics, type CareRecordTopic } from "./care-topics";

export type CareEntry = { type: "record"; kind: CareRecordEntry } | { type: "participation"; kind: CareParticipationEntry } | { type: "plan" } | { type: "diary" } | { type: "goal"; kind: "create" | "update" | "status"; goalId?: string };
const recordTopics = careRecordTopics;
const participationTitles: Record<CareParticipationEntry, string> = { sleep: "Add sleep observation", sleep_diary: "Add diary night", sleep_activation: "Set up a sleep diary", child_settings: "Child participation settings", child_contribution: "Add child's contribution" };

export function CareWorkspace({ patientId, section = "records", onNavigate, externalEntry, onEntryConsumed, onViewQuestionnaires, onSetupComplete, setupReturnFocusRef, emptyRecordAction }: {
  patientId: string; section?: CareSection; onNavigate(section: CareSection): void;
  externalEntry?: CareEntry | null; onEntryConsumed?(): void; onViewQuestionnaires?(): void; onSetupComplete?(): void;
  setupReturnFocusRef?: RefObject<HTMLButtonElement | null>;
  emptyRecordAction?: ReactNode;
}) {
  const { state } = useDemo();
  const [entry, setEntry] = useState<CareEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [setupWasIncomplete, setSetupWasIncomplete] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [checklistOpen, setChecklistOpen] = useState(section === "before");
  const [setupReturnSection, setSetupReturnSection] = useState<CareSection>(["setup", "plan", "before"].includes(section) ? "records" : section);
  const careHeading = useRef<HTMLHeadingElement>(null);
  const checklistReturnFocus = useRef<HTMLElement | null>(null);
  const patient = state.patients.find((item) => item.id === patientId)!;
  const setupOpen = ["setup", "plan"].includes(section);
  const pendingSetup = pendingCareSetupItems(state, patientId);
  const completingSetup = Boolean(onSetupComplete) && setupOpen && setupWasIncomplete && saved && pendingSetup.length === 0;
  useEffect(() => { if (completingSetup && !busy) onSetupComplete?.(); }, [completingSetup, busy, onSetupComplete]);
  const recordsSection = setupOpen ? setupReturnSection : section;
  useEffect(() => { if (!setupOpen && section !== "before") setSetupReturnSection(section); }, [section, setupOpen]);
  useEffect(() => { setChecklistOpen(recordsSection === "before"); if (recordsSection === "before") checklistReturnFocus.current = setupReturnFocusRef?.current ?? careHeading.current; }, [patientId, recordsSection, setupReturnFocusRef]);
  const topic = (recordTopics.some((item) => item.key === recordsSection) ? recordsSection : "records") as CareRecordTopic;
  function openSetup() { checklistReturnFocus.current = setupReturnFocusRef?.current ?? careHeading.current; setChecklistOpen(false); if (section !== "before") setSetupReturnSection(section); onNavigate("setup"); }
  function closeDialog() { setEntry(null); setChecklistOpen(false); if (setupOpen || section === "before") onNavigate(setupReturnSection); }
  function open(next: CareEntry) { setBusy(false); setSaved(false); setSetupWasIncomplete(pendingSetup.length > 0); setResetKey((value) => value + 1); setEntry(next); }
  useEffect(() => { if (externalEntry) { open(externalEntry); onEntryConsumed?.(); } }, [externalEntry]);
  const goal = entry?.type === "goal" && entry.goalId ? state.personalisedGoals.find((item) => item.id === entry.goalId && item.patientId === patientId) : undefined;
  const title = entry?.type === "record" ? careRecordTitles[entry.kind] : entry?.type === "participation" ? participationTitles[entry.kind] : entry?.type === "plan" ? "Monitoring settings" : entry?.type === "diary" ? "Sleep diary" : entry?.type === "goal" ? (entry.kind === "create" ? "Set a goal" : entry.kind === "status" ? "Change goal status" : "Update goal") : setupOpen ? "Care setup" : "Recording checklist";
  function acknowledge() { setResetKey((value) => value + 1); setSaved(true); }
  const recordFilter = <RecordFilterField label="Browse care records" value={topic} onChange={(value) => onNavigate(value as CareSection)} options={recordTopics.map((item) => ({ value: item.key, label: item.label }))} />;
  const categoryEntries: Partial<Record<CareRecordTopic, { label: string; entry: CareEntry }>> = {
    clinical: { label: "Add clinical information", entry: { type: "record", kind: "clinical" } },
    treatment: { label: "Record medication event", entry: { type: "record", kind: "medication" } },
    interventions: { label: "Add intervention", entry: { type: "record", kind: "intervention" } },
    physical: { label: "Add physical health record", entry: { type: "record", kind: "physical" } },
    tolerability: { label: "Record tolerability", entry: { type: "record", kind: "tolerability" } },
    sleep: { label: "Add sleep observation", entry: { type: "participation", kind: "sleep" } },
    goals: { label: "Set a goal", entry: { type: "goal", kind: "create" } },
    child: { label: "Participation settings", entry: { type: "participation", kind: "child_settings" } },
  };
  const categoryEntry = categoryEntries[topic];
  const topicAction = categoryEntry ? <Button variant="secondary" onClick={() => open(categoryEntry.entry)}>{categoryEntry.label}</Button> : undefined;
  const emptyAction = categoryEntry ? <Button onClick={() => open(categoryEntry.entry)}>{categoryEntry.label}</Button> : emptyRecordAction ?? <Button onClick={() => open({ type: "record", kind: "clinical" })}>Add clinical information</Button>;
  const physicalContext = state.physicalHealthMeasurements.some((item) => item.patientId === patientId) || state.physicalMonitoringRequirements.some((item) => item.patientId === patientId);
  const diaryContext = state.sleepLayerActivations.some((item) => item.patientId === patientId) || state.sleepDiaryEntries.some((item) => item.patientId === patientId);

  return <section aria-label="Care" className="flex min-w-0 flex-col gap-4">
      <CareEventHistory patientId={patientId} topic={topic} recordFilter={recordFilter} headingRef={careHeading} headerAction={topicAction} emptyAction={emptyAction} onUpdateGoal={(goalId) => open({ type: "goal", kind: "update", goalId })} onGoalStatus={(goalId) => open({ type: "goal", kind: "status", goalId })} onOpenSetup={openSetup} />
      {topic === "physical" && physicalContext ? <Disclosure><summary>Monitoring and calculation details</summary><div className="mt-4"><LongitudinalCare patientId={patientId} section="physical" readOnly embedded /></div></Disclosure> : null}
      {topic === "sleep" && diaryContext ? <Disclosure><summary>Sleep diary details</summary><div className="mt-4"><SleepMonitoringPanel patientId={patientId} readOnly embedded /></div></Disclosure> : null}
      {topic === "child" ? <Disclosure><summary>Participation details</summary><div className="mt-4"><ChildParticipationPanel patientId={patientId} readOnly embedded /></div></Disclosure> : null}

    {entry || checklistOpen || setupOpen ? <Modal key={entry ? "entry" : setupOpen ? "setup" : "checklist"} title={title} busy={busy} dirty={completingSetup ? false : undefined} resetKey={resetKey} returnFocusRef={checklistOpen ? checklistReturnFocus : setupOpen ? setupReturnFocusRef ?? careHeading : careHeading} onClose={closeDialog} onNavigateAway={() => { setEntry(null); setChecklistOpen(false); }} backAction={entry && checklistOpen ? { label: "Back to recording checklist", onBack: () => setEntry(null) } : entry && setupOpen ? { label: "Back to care setup", onBack: () => setEntry(null) } : checklistOpen ? { label: "Back to care setup", onBack: openSetup } : undefined} context={patient.givenName} description={entry?.type === "plan" ? "Each action is saved when you confirm it. Closing this window does not undo an applied change." : undefined}>
      {!entry ? setupOpen ? <CareSetup patientId={patientId} onOpen={open} onOpenChecklist={() => { setChecklistOpen(true); onNavigate("before"); }} /> : <RecordingChecklist patientId={patientId} onOpenSetup={openSetup} onOpen={open} /> : saved && entry.type !== "plan" ? <SavedEntry message={(entry.type === "participation" && ["child_settings", "sleep_activation"].includes(entry.kind)) || (entry.type === "record" && entry.kind === "physical_schedule") ? "Care settings saved." : "Saved to the child's record."} onDone={() => setEntry(null)} /> : <>
        {entry.type === "record" ? <CareRecordForm patientId={patientId} kind={entry.kind} onBusyChange={setBusy} onSaved={acknowledge} /> : null}
        {entry.type === "participation" ? <CareParticipationForm patientId={patientId} kind={entry.kind} onBusyChange={setBusy} onSaved={acknowledge} /> : null}
        {entry.type === "plan" ? <><p className="mb-4 text-sm text-text-secondary">Existing questionnaire requests are managed in Evidence.{onViewQuestionnaires ? <Button variant="ghost" className="ml-1" onClick={onViewQuestionnaires}>View questionnaires</Button> : null}</p><MeasurementPlanPanel patientId={patientId} embedded showRequestControls={false} onBusyChange={setBusy} onSaved={acknowledge} /></> : null}
        {entry.type === "diary" ? <SleepMonitoringPanel patientId={patientId} readOnly /> : null}
        {entry.type === "goal" && entry.kind === "create" ? <GoalCreate patientId={patientId} embedded onBusyChange={setBusy} onDone={acknowledge} /> : null}
        {entry.type === "goal" && entry.kind === "update" && goal ? <><p className="mb-5 font-semibold text-heading">{goal.title}</p><GoalUpdate goal={goal} embedded onBusyChange={setBusy} onDone={acknowledge} /></> : null}
        {entry.type === "goal" && entry.kind === "status" && goal ? <CareGoalStatusForm goal={goal} onBusyChange={setBusy} onSaved={acknowledge} /> : null}
      </>}
    </Modal> : null}
  </section>;
}

function RecordingChecklist({ patientId, onOpenSetup, onOpen }: { patientId: string; onOpenSetup(): void; onOpen(entry: CareEntry): void }) {
  const { state } = useDemo();
  const gaps = applicableInformationGaps(state, patientId);
  const actions: Record<string, { entry: CareEntry; label: string }> = { Treatment: { entry: { type: "record", kind: "medication" }, label: "Record treatment" }, "Side effects": { entry: { type: "record", kind: "tolerability" }, label: "Record tolerability" }, "Physical health": { entry: { type: "record", kind: "physical" }, label: "Record physical health" }, Goals: { entry: { type: "goal", kind: "create" }, label: "Set a goal" } };
  return <section aria-label="Recording checklist"><p className="max-w-prose text-sm leading-6 text-text-secondary">Recording status is not a determination of clinical readiness to start treatment.</p>{gaps.length ? <ul className="mt-5 divide-y divide-divider border-y border-divider">{gaps.map((gap) => <li key={gap} className="grid items-center gap-3 py-5 sm:grid-cols-[minmax(0,1fr)_auto]"><span className="text-sm text-heading">{gap === "Side effects" ? "Tolerability" : gap}</span>{actions[gap] ? <Button variant="secondary" className="justify-self-start sm:justify-self-end" onClick={() => onOpen(actions[gap].entry)}>{actions[gap].label}</Button> : <Button variant="secondary" className="justify-self-start sm:justify-self-end" onClick={onOpenSetup}>Open care setup</Button>}</li>)}</ul> : <p className="mt-5 border-y border-divider py-5 text-sm text-text-secondary">All configured items are recorded.</p>}</section>;
}

function CareSetup({ patientId, onOpen, onOpenChecklist }: { patientId: string; onOpen(entry: CareEntry): void; onOpenChecklist(): void }) {
  const { state } = useDemo();
  const plan = state.measurementPlans.find((item) => item.patientId === patientId);
  const profile = state.childParticipationProfiles.find((item) => item.patientId === patientId);
  const diary = state.sleepLayerActivations.find((item) => item.patientId === patientId && item.layerKey === "seven_night_diary" && item.status === "active");
  const requirements = state.physicalMonitoringRequirements.filter((item) => item.patientId === patientId);
  const gaps = applicableInformationGaps(state, patientId);
  return <section><p className="max-w-prose text-sm text-text-secondary">Configure monitoring and participation. These settings describe how care is organised; observations and care events are kept in Care history.</p><DividerList className="mt-6 border-y border-divider">
    <SetupRow title="Recording checklist" description="Review recording status and open any items still to record." fact={gaps.length ? `${gaps.length} item${gaps.length === 1 ? "" : "s"} still to record.` : "All configured items are recorded."} factTone={gaps.length ? "warning" : "success"} onOpen={onOpenChecklist} action="View checklist" />
    <SetupRow title="Monitoring plan" description="Stage, recurring schedule and plan controls." fact={plan ? <span className="flex flex-wrap items-center gap-2"><Badge tone="info">{plan.name}</Badge><Badge tone={plan.status === "active" ? "success" : plan.status === "suspended" ? "warning" : "info"}>{sentenceLabel(plan.status)}</Badge></span> : "No plan is configured."} factTone="warning" onOpen={() => onOpen({ type: "plan" })} action={plan ? "Manage monitoring" : "Set up monitoring"} />
    <SetupRow title="Physical monitoring" description="Optional custom requirements, due dates and recorded rationale." fact={requirements.length ? `${requirements.length} recorded requirement${requirements.length === 1 ? "" : "s"}` : "No custom requirements are recorded."} factTone={requirements.length ? "info" : "neutral"} onOpen={() => onOpen({ type: "record", kind: "physical_schedule" })} action="Configure requirements" />
    <SetupRow title="Child participation" description="Participation mode, guardian authority, assent and sharing scope." fact={profile ? <span className="flex flex-wrap items-center gap-2"><Badge tone={profile.status === "enabled" ? "success" : "neutral"}>{sentenceLabel(profile.status)}</Badge><Badge tone="info">{sentenceLabel(profile.participationMode)}</Badge><Badge tone={profile.assentStatus === "agreed" ? "success" : profile.assentStatus === "not_recorded" ? "warning" : "neutral"}>Assent {sentenceLabel(profile.assentStatus).toLowerCase()}</Badge></span> : "Participation has not been configured."} factTone="warning" onOpen={() => onOpen({ type: "participation", kind: "child_settings" })} action="Participation settings" />
    <SetupRow title="Sleep diary" description="Optional seven-night diary. Individual nights are recorded separately." fact={diary ? `Diary active since ${displayDate(diary.activatedOn)}` : "No seven-night diary is active."} factTone={diary ? "success" : "neutral"} onOpen={() => onOpen(diary ? { type: "diary" } : { type: "participation", kind: "sleep_activation" })} action={diary ? "View diary" : "Set up diary"} />
  </DividerList></section>;
}
function SetupRow({ title, description, fact, factTone = "info", action, onOpen }: { title: string; description: string; fact: ReactNode; factTone?: BadgeTone; action: string; onOpen(): void }) {
  return <article className="grid gap-5 py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"><div className="min-w-0"><h3 className="font-semibold text-heading">{title}</h3><p className="mt-2 text-sm leading-6 text-text-secondary">{description}</p><p className="mt-2 text-sm text-heading">{typeof fact === "string" ? <Badge tone={factTone}>{fact}</Badge> : fact}</p></div><Button variant="secondary" className="justify-self-start sm:justify-self-end" onClick={onOpen}><SlidersHorizontal className="size-4" aria-hidden="true" />{action}</Button></article>;
}

function SavedEntry({ onDone, message: text }: { onDone(): void; message: string }) {
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => { message.current?.focus(); }, []);
  return <div className="flex flex-col items-start gap-5"><p ref={message} role="status" tabIndex={-1} className="text-heading">{text}</p><ModalActions cancelLabel={null}><Button onClick={onDone}>Done</Button></ModalActions></div>;
}
