import { FeedbackNotice } from "../ui/save-feedback";
import { Select } from "../ui/input";
import { Disclosure } from "../ui/disclosure";
import { CalendarPlus, Pause, Play, Send, StopCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isOpenRequest, requestStatusLabel } from "../domain/collection";
import type { Informant } from "../domain/instrument";
import type { MeasurementRequest } from "../domain/model";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { FormField } from "../ui/form";
import { Modal, ModalActions } from "../ui/modal";
import { ActionMenu } from "../ui/action-menu";
import { Section, SectionContent, SectionHeader, SectionHeading } from "../ui/section";
import { EvidenceInfo } from "../ui/evidence-info";
import { useDemo } from "./use-demo";
import { featureFlags } from "../lib/feature-flags";
import { QuestionnaireRequestControls } from "./QuestionnaireRequestControls";
import { AddMeasureForm } from "./AddMeasureForm";
import { beforeAppNavigation } from "./app-navigation";

export function MeasurementPlanPanel({ patientId, embedded = false, showRequestControls = true, controlsOnly = false, onBusyChange, onSaved }: { patientId: string; embedded?: boolean; showRequestControls?: boolean; controlsOnly?: boolean; onBusyChange?(busy: boolean): void; onSaved?(): void }) {
  const demo = useDemo();
  const { state, user } = demo;
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [stageEditorOpen, setStageEditorOpen] = useState(false);
  const busyRef = useRef(false);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  useEffect(() => {
    const navigating = (event: Event) => { if (busyRef.current) event.preventDefault(); };
    const leaving = (event: BeforeUnloadEvent) => { if (busyRef.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener(beforeAppNavigation, navigating);
    window.addEventListener("beforeunload", leaving);
    return () => { window.removeEventListener(beforeAppNavigation, navigating); window.removeEventListener("beforeunload", leaving); };
  }, []);
  const plan = state.measurementPlans.find((item) => item.patientId === patientId);
  const version = plan ? state.measurementPlanVersions.find((item) => item.planId === plan.id && item.version === plan.currentVersion) : undefined;
  const items = version ? state.measurementPlanItems.filter((item) => item.planVersionId === version.id && item.isEnabled) : [];
  const requests = state.measurementRequests.filter((item) => item.patientId === patientId);
  const profile = state.measurementProfiles.find((item) => item.key === (version?.profileKey ?? "paediatric_adhd_demo") && (!version?.profileVersion || item.version === version.profileVersion));
  const stages = profile?.definition.stages ?? [];
  const [selectedStage, setSelectedStage] = useState(() => featureFlags.threadChapters && !plan ? "" : String(version?.stageKey ?? profile?.definition.defaultStage ?? "P1"));
  const selectedStageDefinition = stages.find((stage) => stage.key === selectedStage);
  useEffect(() => {
    setSelectedStage(featureFlags.threadChapters && !plan ? "" : String(version?.stageKey ?? profile?.definition.defaultStage ?? "P1"));
  }, [patientId, plan?.id, version?.id, version?.stageKey, profile?.definition.defaultStage]);

  const itemDetails = useMemo(() => items.map((item) => ({
    ...item,
    definition: state.instrumentDefinitions.find(({ id }) => id === item.instrumentDefinitionId),
    request: requests.find((request) => request.requestKind === "plan" && request.planVersionId === version?.id && request.instrumentDefinitionId === item.instrumentDefinitionId && request.respondent === item.informant && isOpenRequest(request)),
  })), [items, requests, state.instrumentDefinitions, version?.id]);
  const otherOpenRequests = requests.filter((request) => isOpenRequest(request) && !itemDetails.some((item) => item.request?.id === request.id));

  async function run(operation: () => Promise<void>, success: string) {
    if (busyRef.current) return false;
    busyRef.current = true; setBusy(true); setNotice(null); setFailed(false);
    try { await operation(); setNotice(success); onSaved?.(); return true; }
    catch (error) { setFailed(true); setNotice(message(error)); return false; }
    finally { busyRef.current = false; setBusy(false); }
  }

  async function issue(definitionId: string, informant: Informant) {
    if (!version) return;
    const due = new Date(); due.setDate(due.getDate() + 7);
    await run(async () => { await demo.issueMeasurementRequest({ patientId, definitionId, informant, dueDate: due.toISOString().slice(0, 10), requestKind: "plan", planVersionId: version.id }); }, `${capitalize(informant)} request issued.`);
  }

  const extraRequestTools = showRequestControls && otherOpenRequests.length ? <section className="mt-6" aria-labelledby="other-open-requests-heading"><h3 id="other-open-requests-heading" className="font-semibold text-heading">{plan ? "Other open requests" : "Open requests"}</h3><p className="mt-1 text-sm text-text-secondary">One-off, review and earlier plan requests remain separate from the current schedule.</p><div className="mt-3 flex flex-col gap-3">{otherOpenRequests.map((request) => <article key={request.id} className="divider-row py-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-heading">{request.displayName}</p><p className="mt-1 text-sm text-text-secondary">{capitalize(request.respondent)} · {requestPurpose(request)} · {request.dueLabel}</p>{request.planVersionId ? <p className="mt-1 text-xs text-text-secondary">{requestVersionLabel(request, state.measurementPlanVersions)}</p> : null}</div><Badge tone={["issued", "pending", "overdue"].includes(request.status) ? "warning" : request.status === "draft" ? "neutral" : "info"}>{requestStatusLabel(request.status)}</Badge></div><QuestionnaireRequestControls request={request} onBusyChange={setBusy} onSaved={onSaved} embedded /></article>)}</div></section> : null;

  const additionalMeasure = showRequestControls ? <Disclosure className="mt-4 py-4"><summary>Add or request another measure</summary><div className="mt-4"><AddMeasureForm patientId={patientId} onBusyChange={setBusy} onSaved={(text) => { setNotice(text); onSaved?.(); }} /></div></Disclosure> : null;

  if (controlsOnly && (user?.role !== "clinician" || !plan || plan.status === "completed")) return null;

  if (!plan && featureFlags.threadChapters) return <PlanSurface embedded={embedded} busy={busy}>
    <SectionHeader variant={embedded ? "embedded" : "section"}><div><SectionHeading>Agree what to monitor</SectionHeading><p className="mt-2 max-w-2xl text-sm text-text-secondary">Choose a provisional stage to preview the schedule. Nothing is requested or sent when you confirm the plan.</p></div><EvidenceInfo explanationKey="uc-10-measurement-scheduling" /></SectionHeader>
    <SectionContent variant={embedded ? "flush" : "section"}><FormField className="max-w-xl" label="Care stage" required><Select aria-label="Care stage" value={selectedStage} onChange={(event) => setSelectedStage(event.target.value)} className="mt-2"><option value="">Choose a stage</option>{stages.map((stage) => <option key={stage.key} value={stage.key}>{stage.label}</option>)}</Select></FormField>{selectedStageDefinition ? <Section className="mt-5 py-4"><h3 className="font-semibold text-heading">{selectedStageDefinition.label}</h3><p className="mt-2 text-sm text-text-secondary">{selectedStageDefinition.purpose}</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{(["parent", "teacher"] as const).map((informant) => { const scheduled = (selectedStageDefinition.items as { informant?: string; cadence?: string; instrumentKey?: string }[]).filter((item) => item.informant === informant); return <div key={informant} className="rounded-xl bg-workspace-bg p-3"><p className="text-xs font-semibold uppercase tracking-label text-text-secondary">{capitalize(informant)}</p><p className="mt-1 text-sm text-heading">{scheduled.length ? scheduled.map((item) => `${String(item.instrumentKey).toUpperCase()}, ${String(item.cadence).replaceAll("_", " ")}`).join("; ") : "No questionnaire scheduled"}</p></div>; })}</div>{selectedStageDefinition.recordRequirements?.length ? <Disclosure className="mt-4"><summary>Other information in this stage</summary><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-text-secondary">{selectedStageDefinition.recordRequirements.map((item) => <li key={item}>{item}</li>)}</ul></Disclosure> : null}</Section> : null}<Button className="mt-5" disabled={busy || !selectedStage} onClick={() => void run(() => demo.confirmMeasurementPlan(patientId, selectedStage), "Measurement plan confirmed. No questionnaire has been sent.")}><CalendarPlus className="h-4 w-4" />Confirm plan</Button><p className="mt-3 text-xs text-text-secondary">Provisional profile v{profile?.version}. Clinician confirmation records the configuration and audit event. Requests remain a separate action.</p>{extraRequestTools}{additionalMeasure}{notice ? <Notice text={notice} failed={failed} /> : null}</SectionContent>
  </PlanSurface>;

  if (!plan) return <PlanSurface embedded={embedded} busy={busy}>
    <SectionHeader variant={embedded ? "embedded" : "section"}><div><SectionHeading>Set a simple schedule</SectionHeading></div><EvidenceInfo explanationKey="uc-10-measurement-scheduling" /></SectionHeader>
    <SectionContent variant={embedded ? "flush" : "section"}><p className="max-w-2xl text-sm text-text-secondary">Start with the provisional paediatric ADHD monitoring profile. It keeps parent and teacher contributions separate and can be suspended or completed at any time.</p><Button className="mt-4" disabled={busy} onClick={() => void run(() => demo.createMeasurementPlan(patientId), "Measurement plan created.")}><CalendarPlus className="h-4 w-4" /> Create plan</Button>{extraRequestTools}{additionalMeasure}{notice ? <Notice text={notice} failed={failed} /> : null}</SectionContent>
  </PlanSurface>;

  const stageFields = <>
    <div className={`${controlsOnly ? "" : "mt-3 "}flex flex-col items-stretch gap-3 sm:flex-row sm:items-end`}>
      <label className={`block w-full min-w-0 flex-1 text-sm font-semibold text-heading ${controlsOnly ? "" : "max-w-xl"}`}><span className={controlsOnly ? "sr-only" : undefined}>Stage</span><Select value={selectedStage} disabled={plan.status === "completed"} onChange={(event) => setSelectedStage(event.target.value)} className={`${controlsOnly ? "" : "mt-2 "}min-h-11 w-full rounded-xl border border-field bg-surface px-3 font-normal`}>{stages.map((stage) => <option key={stage.key} value={stage.key}>{controlsOnly ? stage.label : `${stage.key} · ${stage.label}`}</option>)}</Select></label>
      <Button variant={controlsOnly ? "brand" : "secondary"} className={controlsOnly ? "shrink-0" : undefined} disabled={busy || plan.status === "completed" || !selectedStageDefinition || version?.stageKey === selectedStage} onClick={() => void run(() => demo.applyMeasurementProfileStage(plan.id, selectedStage), "Monitoring stage applied as a new plan version.")}>Apply stage</Button>
    </div>
    {selectedStageDefinition?.purpose ? <p className="mt-2 text-sm leading-6 text-text-secondary">{selectedStageDefinition.purpose}</p> : null}
    <div className={controlsOnly ? "mt-3 space-y-1 text-xs leading-5 text-text-secondary" : "mt-3 space-y-2 text-xs leading-5 text-text-secondary"}>
      {(selectedStageDefinition?.items?.length ?? 0) === 0 ? <p>This stage records care requirements without fabricating an unavailable questionnaire schedule.</p> : null}
      <p>Provisional profile v{profile?.version}. Clinician confirmation is required. This configuration is not clinical advice.</p>
    </div>
  </>;
  const statusActions = <div className={`${controlsOnly ? "" : "mt-3 "}flex flex-wrap gap-2`}>
    {plan.status === "active" ? <Button variant="secondary" disabled={busy} onClick={() => void run(() => demo.setMeasurementPlanStatus(plan.id, "suspended", "Clinician suspended collection"), "Measurement plan suspended.")}><Pause className="h-4 w-4" aria-hidden="true" />Suspend</Button> : null}
    {plan.status === "suspended" ? <Button variant="secondary" disabled={busy} onClick={() => void run(() => demo.setMeasurementPlanStatus(plan.id, "active", "Clinician resumed collection"), "Measurement plan resumed.")}><Play className="h-4 w-4" aria-hidden="true" />Resume</Button> : null}
    {plan.status !== "completed" ? <Button variant="ghost" disabled={busy} onClick={() => void run(() => demo.setMeasurementPlanStatus(plan.id, "completed", "Clinician completed collection plan"), "Measurement plan completed.")}><StopCircle className="h-4 w-4" aria-hidden="true" />Complete</Button> : null}
  </div>;

  if (controlsOnly) {
    const actions = [
      ...(stages.length ? [{ label: "Change stage", onSelect: () => { setSelectedStage(String(version?.stageKey ?? profile?.definition.defaultStage ?? "P1")); setNotice(null); setStageEditorOpen(true); } }] : []),
      ...(plan.status === "active" ? [{ label: "Suspend", onSelect: () => void run(() => demo.setMeasurementPlanStatus(plan.id, "suspended", "Clinician suspended collection"), "Measurement plan suspended.") }] : []),
      ...(plan.status === "suspended" ? [{ label: "Resume", onSelect: () => void run(() => demo.setMeasurementPlanStatus(plan.id, "active", "Clinician resumed collection"), "Measurement plan resumed.") }] : []),
      { label: "Complete", onSelect: () => void run(() => demo.setMeasurementPlanStatus(plan.id, "completed", "Clinician completed collection plan"), "Measurement plan completed.") },
    ];
    async function applyStage() {
      const acknowledged = await run(() => demo.applyMeasurementProfileStage(plan!.id, selectedStage), "Monitoring stage applied as a new plan version.");
      if (acknowledged) setStageEditorOpen(false);
    }
    return <>
      <fieldset disabled={busy} className="relative flex min-w-0 flex-wrap items-center justify-end gap-2">
        <ActionMenu label="Plan actions" disabled={busy} actions={actions} />
      </fieldset>
      {!stageEditorOpen && notice ? <Notice text={notice} failed={failed} /> : null}
      {stageEditorOpen ? <Modal title="Change monitoring stage" context={state.patients.find((item) => item.id === patientId)?.givenName} description="Choose a stage, then apply it to save a new plan version." busy={busy} onClose={() => setStageEditorOpen(false)}>
        <ModalActions busy={busy}><Button disabled={busy || !selectedStageDefinition || version?.stageKey === selectedStage} onClick={() => void applyStage()}>{busy ? "Applying stage..." : "Apply stage"}</Button></ModalActions>
        <fieldset disabled={busy} className="space-y-5">
          <FormField label="Stage" required><Select required value={selectedStage} onChange={(event) => setSelectedStage(event.target.value)} >{stages.map((stage) => <option key={stage.key} value={stage.key}>{stage.label}</option>)}</Select></FormField>
          {selectedStageDefinition?.purpose ? <p className="max-w-prose text-sm leading-6 text-text-secondary">{selectedStageDefinition.purpose}</p> : null}
          <p className="text-xs leading-5 text-text-secondary">Provisional profile v{profile?.version}. Clinician confirmation is required. This configuration is not clinical advice.</p>
          {(selectedStageDefinition?.items?.length ?? 0) === 0 ? <p className="text-xs leading-5 text-text-secondary">This stage records care requirements without fabricating an unavailable questionnaire schedule.</p> : null}
        </fieldset>
        {notice ? <Notice text={notice} failed={failed} /> : null}
      </Modal> : null}
    </>;
  }

  return <PlanSurface embedded={embedded} busy={busy}>
    <SectionHeader variant={embedded ? "embedded" : "section"}><div className="flex flex-wrap items-start justify-between gap-3"><div><SectionHeading>{plan.name}</SectionHeading><p className="mt-1 text-sm text-text-secondary">Version {plan.currentVersion} · effective {dateLabel(version?.effectiveFrom)}</p>{version ? <p className="mt-2 text-sm font-semibold text-heading">{stages.find((stage) => stage.key === version.stageKey)?.label ?? version.stageKey}</p> : null}</div><Badge tone={["active", "completed"].includes(plan.status) ? "success" : plan.status === "suspended" ? "warning" : "info"}>{capitalize(plan.status)}</Badge></div></SectionHeader>
    <SectionContent variant={embedded ? "flush" : "section"}>
      <div className="space-y-3">{itemDetails.map((item) => <article key={item.id} className="divider-row py-4">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="font-semibold text-heading">{item.definition?.displayName ?? "Instrument"}</p><p className="mt-1 text-sm capitalize text-text-secondary">{item.informant} · {item.cadence} schedule</p>{showRequestControls && item.request ? <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2"><Badge tone={item.request.status === "completed" ? "success" : ["issued", "pending", "overdue"].includes(item.request.status) ? "warning" : ["cancelled", "expired", "draft"].includes(item.request.status) ? "neutral" : "info"}>{requestStatusLabel(item.request.status)}</Badge><span className="text-xs text-text-secondary">{item.request.dueLabel}</span></div> : null}</div><div className="flex flex-wrap gap-2">{plan.status === "active" && !item.request && item.definition ? <Button variant="secondary" disabled={busy} onClick={() => void issue(item.definition!.id, item.informant)}><Send className="h-4 w-4" /> Issue</Button> : null}</div></div>
        {showRequestControls && item.request ? <QuestionnaireRequestControls request={item.request} onBusyChange={setBusy} onSaved={onSaved} embedded /> : null}
        {plan.status !== "completed" && item.definition ? <Disclosure className="mt-3"><summary>Change frequency</summary><div className="mt-3 flex flex-wrap gap-2">{(["monthly", "quarterly", "ad_hoc"] as const).map((cadence) => <Button key={cadence} variant="ghost" disabled={busy || item.cadence === cadence} onClick={() => void run(() => demo.reviseMeasurementPlanItem(plan.id, item.definition!.id, item.informant, cadence), `${capitalize(item.informant)} schedule changed to ${cadence.replaceAll("_", " ")}.`)}>{capitalize(cadence)}</Button>)}</div></Disclosure> : null}
      </article>)}</div>
      {extraRequestTools}
      {stages.length ? <Disclosure className="mt-4 py-4"><summary>Change monitoring stage</summary>{stageFields}</Disclosure> : null}
      <Disclosure className="mt-4 py-4"><summary>Plan controls</summary>{statusActions}</Disclosure>
      {additionalMeasure}{notice ? <Notice text={notice} failed={failed} /> : null}
    </SectionContent>
  </PlanSurface>;
}

function Notice({ text, failed = false }: { text: string; failed?: boolean }) { return <FeedbackNotice tone={failed ? "error" : "success"}>{text}</FeedbackNotice>; }
function capitalize(value: string) { return value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " "); }
function dateLabel(value?: string) { return value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "not set"; }
function message(error: unknown) { return error instanceof Error ? error.message : "The operation could not be completed."; }

function PlanSurface({ children, embedded, busy }: { children: ReactNode; embedded: boolean; busy: boolean }) {
  const content = <fieldset disabled={busy} className="min-w-0">{children}</fieldset>;
  return embedded ? content : <Section>{content}</Section>;
}
function requestPurpose(request: MeasurementRequest) {
  return ({ plan: "Plan request", ad_hoc: "One-off request", review: "Review request", family_initiated: "Family-initiated request" })[request.requestKind];
}
function requestVersionLabel(request: MeasurementRequest, versions: ReturnType<typeof useDemo>["state"]["measurementPlanVersions"]) {
  const version = versions.find((item) => item.id === request.planVersionId);
  return version ? `Plan version ${version.version}` : "Plan version unavailable";
}
