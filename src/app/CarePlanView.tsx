import { LabelValue, LabelValueList } from "../ui/label-value";
import { EmptyState } from "../ui/section";
import type { MeasurementRequest } from "../domain/model";
import { useRef, useState, type ReactNode } from "react";
import { requestStatusLabel } from "../domain/collection";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EvidenceInfo } from "../ui/evidence-info";
import { Modal } from "../ui/modal";
import { cn } from "../ui/utils";
import { useDemo } from "./use-demo";
import { MeasurementPlanPanel } from "./MeasurementPlanPanel";

export function CarePlanView({ patientId, onManage, onManageRequests, compact = false, showDetails = true, hideHeading = false, inlineControls = false, appearance = "divider", stageHeading = false, showProvisionalNotice = true, headerActions, summary = false, summaryLayout = "row", className }: { patientId: string; onManage?(): void; onManageRequests?(): void; compact?: boolean; showDetails?: boolean; hideHeading?: boolean; inlineControls?: boolean; appearance?: "card" | "divider" | "plain"; stageHeading?: boolean; showProvisionalNotice?: boolean; headerActions?: ReactNode; summary?: boolean; summaryLayout?: "row" | "fields"; className?: string }) {
  const { state, user } = useDemo();
  const plan = state.measurementPlans.find((item) => item.patientId === patientId);
  const showInlineControls = inlineControls && Boolean(plan) && plan?.status !== "completed" && user?.role === "clinician";
  const Heading = appearance === "plain" ? "h3" : "h2";
  const version = plan ? state.measurementPlanVersions.find((item) => item.planId === plan.id && item.version === plan.currentVersion) : undefined;
  const profile = version ? state.measurementProfiles.find((item) => item.key === version.profileKey && (!version.profileVersion || item.version === version.profileVersion)) : undefined;
  const stage = profile?.definition.stages?.find((item) => item.key === version?.stageKey);
  const currentStage = stage?.label ?? version?.stageKey;
  const hasStageHeading = compact && stageHeading && Boolean(currentStage);
  const items = version ? state.measurementPlanItems.filter((item) => item.planVersionId === version.id && item.isEnabled) : [];
  const requests = state.measurementRequests.filter((item) => item.patientId === patientId);
  const groups = [
    { label: "Current plan requests", rows: requests.filter((item) => item.requestKind === "plan" && Boolean(version) && item.planVersionId === version!.id) },
    { label: "Other plan requests", rows: requests.filter((item) => item.requestKind === "plan" && (!version || item.planVersionId !== version.id)) },
    { label: "One-off requests", rows: requests.filter((item) => item.requestKind === "ad_hoc") },
    { label: "Review requests", rows: requests.filter((item) => item.requestKind === "review") },
    { label: "Family-initiated requests", rows: requests.filter((item) => item.requestKind === "family_initiated") },
  ];

  const summaryActions = summary && (showInlineControls || onManage || headerActions) ? <div className="flex min-w-0 flex-wrap gap-2">{showInlineControls ? <MeasurementPlanPanel key={plan?.id} patientId={patientId} embedded controlsOnly showRequestControls={false} /> : onManage ? <Button variant="secondary" onClick={onManage}>{plan ? "Monitoring settings" : "Set up plan"}</Button> : null}{headerActions}</div> : null;

  if (summary && summaryLayout === "fields") return <section aria-label="Monitoring plan" className={cn("flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2", className)}>
    <div className="flex min-w-0 items-end gap-3">
      <LabelValueList columns={1}><LabelValue className="min-w-0" label="Monitoring plan">{plan ? currentStage ?? "Stage not recorded" : "Not recorded"}</LabelValue></LabelValueList>
      {plan ? <Badge tone={["active", "completed"].includes(plan.status) ? "success" : plan.status === "suspended" ? "warning" : "info"} className="shrink-0">{label(plan.status)}</Badge> : null}
    </div>
    {summaryActions}
  </section>;

  if (summary) return <section aria-label="Monitoring plan" className={cn("flex min-w-0 flex-wrap items-center justify-between gap-x-5 gap-y-2 border-y border-divider py-3", className)}>
    <div className="min-w-0"><h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-6 text-heading">
      <span>Monitoring plan{plan ? <> · <span className="font-semibold">{currentStage ?? plan.name}</span></> : " · Not recorded"}</span>
      {plan ? <Badge tone={["active", "completed"].includes(plan.status) ? "success" : plan.status === "suspended" ? "warning" : "info"}>{label(plan.status)}</Badge> : null}
    </h3>
    {plan ? <p className="text-xs leading-5 text-text-secondary">Version {plan.currentVersion}{version ? ` · effective ${dateLabel(version.effectiveFrom)}` : " · version details unavailable"}</p> : null}</div>
    {summaryActions}
  </section>;

  return <section aria-labelledby="care-plan-heading" className={cn(compact ? appearance === "divider" ? "min-w-0 border-t border-divider pt-6" : appearance === "plain" ? "min-w-0" : "divider-row min-w-0 py-4 sm:p-5" : "flex flex-col gap-7", className)}>
    <header className={showInlineControls || headerActions ? "grid min-w-0 items-start gap-4 sm:grid-cols-[minmax(0,1fr)_auto]" : "flex flex-wrap items-start justify-between gap-4"}>
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-3"><Heading id="care-plan-heading" aria-label={hasStageHeading ? `Monitoring plan: ${currentStage}` : undefined} className={hideHeading ? "sr-only" : appearance === "plain" ? "min-w-0 break-words font-semibold leading-6 text-heading" : "min-w-0 break-words font-serif text-2xl text-heading"}>{hasStageHeading ? <><span className="sr-only">Monitoring plan: </span>{currentStage}</> : "Monitoring plan"}</Heading>{compact && plan ? <Badge tone={["active", "completed"].includes(plan.status) ? "success" : plan.status === "suspended" ? "warning" : "info"}>{label(plan.status)}</Badge> : null}</div>{plan ? <p className="mt-2 text-sm leading-6 text-text-secondary">{compact && plan.name.toLowerCase() !== "monitoring plan" ? `${plan.name} · ` : ""}Version {plan.currentVersion}{version ? ` · effective ${dateLabel(version.effectiveFrom)}` : " · version details unavailable"}</p> : null}</div>
      <div className="flex min-w-0 max-w-full flex-wrap items-start justify-end gap-2 justify-self-end">{showInlineControls ? <MeasurementPlanPanel key={plan?.id} patientId={patientId} embedded controlsOnly showRequestControls={false} /> : onManage ? <Button variant={plan ? "secondary" : "brand"} onClick={onManage}>{plan ? "Monitoring settings" : "Set up plan"}</Button> : null}{headerActions}</div>
    </header>

    {plan ? compact ? hasStageHeading ? null : <LabelValueList columns={1} className="mt-4"><LabelValue className="flex-wrap" label="Current stage">{currentStage ?? "Not recorded"}</LabelValue></LabelValueList> :
      <LabelValueList columns={3} className="border-y border-divider py-5">
        <LabelValue label="Plan">{plan.name}</LabelValue>
        <LabelValue label="Current stage">{stage?.label ?? version?.stageKey ?? "Not recorded"}</LabelValue>
        <LabelValue label="Status"><Badge tone={["active", "completed"].includes(plan.status) ? "success" : plan.status === "suspended" ? "warning" : "info"}>{label(plan.status)}</Badge></LabelValue>
      </LabelValueList>
    : <div className={compact ? "mt-4" : "border-y border-divider py-6"}><h3 className="font-semibold text-heading">No monitoring plan</h3><p className="mt-2 text-sm text-text-secondary">Set up a plan to record what will be monitored.</p></div>}

    {showProvisionalNotice && plan && profile?.provisional ? <p className={`${compact ? "mt-3 " : ""}text-xs leading-5 text-text-secondary`}>Provisional profile v{profile.version}. This configuration is not clinical advice.</p> : null}
    {showDetails ? <PlanDetails compact={compact} context={state.patients.find((item) => item.id === patientId)?.givenName}>
      {plan ? <section aria-labelledby="care-plan-schedule-heading"><h3 id="care-plan-schedule-heading" className="text-lg font-semibold text-heading">Monitoring schedule</h3>{items.length ? <ul className="mt-3 divide-y divide-divider">{items.map((item) => {
        const definition = state.instrumentDefinitions.find((entry) => entry.id === item.instrumentDefinitionId);
        return <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4"><div><p className="font-semibold text-heading">{definition?.displayName ?? "Measure definition unavailable"}</p><p className="mt-1 text-sm text-text-secondary">{label(item.informant)}{definition ? ` · definition v${definition.version}` : ""}</p></div><p className="text-sm text-text-secondary">{label(item.cadence)}</p></li>;
      })}</ul> : <EmptyState compact className="border-t-0" title="No measures enabled" description="Add a measure to this plan when an applicable definition is available. Existing plan versions remain in the history." />}<div className="mt-3"><EvidenceInfo explanationKey="uc-10-measurement-scheduling" /></div></section> : null}

    <section aria-labelledby="care-plan-requests-heading">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 id="care-plan-requests-heading" className="text-lg font-semibold text-heading">Request activity</h3>{requests.length && (onManageRequests ?? onManage) ? <Button variant="ghost" onClick={onManageRequests ?? onManage}>Manage requests</Button> : null}</div>
      {requests.length ? <div className="mt-4 flex flex-col gap-6">{groups.filter((group) => group.rows.length).map((group) => <section key={group.label} aria-label={group.label}><h4 className="text-sm font-semibold text-text-secondary">{group.label}</h4><ul className="mt-2 divide-y divide-divider">{group.rows.map((request) => <RequestRow key={request.id} request={request} versionLabel={request.planVersionId ? planVersionLabel(request.planVersionId, state.measurementPlanVersions) : undefined} />)}</ul></section>)}</div> : <EmptyState compact className="border-t-0" title="No questionnaire requests yet" description="Issued questionnaire requests will appear here with the person reporting and their status." />}
    </section>
    </PlanDetails> : null}
  </section>;
}

function RequestRow({ request, versionLabel }: { request: MeasurementRequest; versionLabel?: string }) {
  return <li className="flex flex-wrap items-start justify-between gap-3 py-4"><div><p className="font-semibold text-heading">{request.displayName}</p><p className="mt-1 text-sm text-text-secondary">{label(request.respondent)} · instrument v{request.instrumentVersion}{request.dueLabel ? ` · ${request.dueLabel}` : request.dueDate ? ` · Due ${dateLabel(request.dueDate)}` : ""}</p>{versionLabel ? <p className="mt-1 text-xs text-text-secondary">{versionLabel}</p> : null}</div><Badge tone={request.status === "completed" ? "success" : ["issued", "pending", "overdue"].includes(request.status) ? "warning" : ["cancelled", "expired", "draft"].includes(request.status) ? "neutral" : "info"}>{requestStatusLabel(request.status)}</Badge></li>;
}

function PlanDetails({ compact, context, children }: { compact: boolean; context?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  if (!compact) return <div className="flex flex-col gap-7">{children}</div>;
  return <div className="mt-4 border-t border-divider pt-3">
    <button ref={trigger} type="button" aria-haspopup="dialog" className="inline-flex min-h-11 items-center rounded text-left text-sm font-semibold text-link underline underline-offset-4 hover:text-heading focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-link" onClick={() => setOpen(true)}>Schedule and request activity</button>
    {open ? <Modal title="Schedule and request activity" context={context} returnFocusRef={trigger} onClose={() => setOpen(false)}><div className="flex flex-col gap-7">{children}</div></Modal> : null}
  </div>;
}

function planVersionLabel(id: string, versions: ReturnType<typeof useDemo>["state"]["measurementPlanVersions"]) {
  const version = versions.find((item) => item.id === id);
  return version ? `Plan version ${version.version}` : "Plan version unavailable";
}
function label(value: string) { return value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " "); }
function dateLabel(value: string) { return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }); }
