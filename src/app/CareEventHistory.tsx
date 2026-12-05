import { EmptyState } from "../ui/section";
import { ClipboardList, Search } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import type { DemoState } from "../domain/model";
import { displayDate } from "../domain/longitudinal";
import { sentenceLabel } from "../domain/story";
import { displayGoalProgress, effectiveGoalStatus } from "../domain/thread-chapters";
import { Button } from "../ui/button";
import { RecordListControls, RecordSearchField } from "../ui/record-list-controls";
import { RecordNarrative, RecordText, RecordTimeline, RecordTimelineEntry } from "../ui/record-timeline";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { clinicalRecordLabels } from "./LongitudinalPanels";
import { useDemo } from "./use-demo";
import { careRecordTopics, type CareRecordTopic } from "./care-topics";

type CareEvent = {
  id: string;
  date: string | null;
  kind: string;
  title: string;
  metadata?: string;
  displayKind?: string;
  recordDetails?: { label: string; value: string | number }[];
  details: string[];
  source: string;
  sourceRecordKey?: string;
  goalId?: string;
  informant?: string;
};

export function CareEventHistory({ patientId, topic = "records", recordFilter, headerAction, emptyAction, headingRef, onUpdateGoal, onGoalStatus, onOpenSetup }: {
  patientId: string; topic?: CareRecordTopic; recordFilter?: ReactNode; headerAction?: ReactNode; emptyAction?: ReactNode; headingRef?: Ref<HTMLHeadingElement>;
  onUpdateGoal?(goalId: string): void; onGoalStatus?(goalId: string): void; onOpenSetup?(): void;
}) {
  const { state } = useDemo();
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const events = careEvents(state, patientId);
  const category = careRecordTopics.find((item) => item.key === topic)!;
  const categoryEvents = events.filter((item) => topic === "records" ? item.kind !== "Goal" : eventTopic(item.kind) === topic);
  const term = query.trim().toLocaleLowerCase("en-AU");
  const matching = categoryEvents.filter((item) => !term || [item.kind, item.title, item.metadata, ...(item.recordDetails ?? []).map((field) => field.value), ...item.details, item.date ? displayDate(item.date) : ""].join(" ").toLocaleLowerCase("en-AU").includes(term));
  if (topic === "goals") matching.sort((left, right) => Number(Boolean(right.goalId)) - Number(Boolean(left.goalId)));
  const visible = showAll ? matching : matching.slice(0, 12);
  useEffect(() => { setShowAll(false); }, [patientId, topic]);
  useEffect(() => { setQuery(""); }, [patientId]);
  function clearSearch() { setQuery(""); setShowAll(false); search.current?.focus(); }

  return <section aria-labelledby="care-history-heading" className="min-w-0">
    <header>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 ref={headingRef} tabIndex={-1} id="care-history-heading" className="font-serif text-2xl text-heading">{category.title}</h2>
        {categoryEvents.length ? headerAction : null}
      </div>
      <p className="mt-2 max-w-prose text-sm text-text-secondary">Dated care events and observations. Configuration is available in {onOpenSetup ? <Button variant="link" aria-label="Open care setup" aria-haspopup="dialog" onClick={onOpenSetup}>Care setup</Button> : "Care setup"}.</p>
    </header>
    {events.length || term ? <RecordListControls>
      {recordFilter}
      {events.length || term ? <RecordSearchField inputRef={search} label="Search records" placeholder="Search type, title or detail" value={query} onChange={(value) => { setQuery(value); setShowAll(false); }} /> : null}
    </RecordListControls> : null}
    {categoryEvents.length || term ? <p role="status" className="mt-4 text-sm text-text-secondary">Showing {visible.length} of {categoryEvents.length} care records{term ? ` matching “${query.trim()}”` : ""}.</p> : null}
    {visible.length ? <RecordTimeline label="Care records">{visible.map((item) => <RecordTimelineEntry key={`${item.kind}-${item.id}`} title={item.title} date={item.date} kind={item.title.toLocaleLowerCase("en-AU") === (item.displayKind ?? item.kind).toLocaleLowerCase("en-AU") ? undefined : item.displayKind ?? item.kind} metadata={item.metadata} informant={item.informant} source={item.source} showSource={false}
      sourceLabel="Record details" sourceDetails={<LabelValueList><LabelValue label="Source">{sentenceLabel(item.source || "Recorded in Threadline")}</LabelValue>{item.sourceRecordKey ? <LabelValue label="Record reference"><span className="[overflow-wrap:anywhere]">{item.sourceRecordKey}</span></LabelValue> : null}{item.recordDetails?.map((field) => <LabelValue key={field.label} label={field.label}>{field.value}</LabelValue>)}</LabelValueList>}
      actions={item.goalId && (onUpdateGoal || onGoalStatus) ? <div className="flex flex-wrap gap-2">{onUpdateGoal ? <Button variant="secondary" onClick={() => onUpdateGoal(item.goalId!)}>Update goal</Button> : null}{onGoalStatus ? <Button variant="ghost" onClick={() => onGoalStatus(item.goalId!)}>Change goal status</Button> : null}</div> : undefined}>
      {item.details.filter((detail) => typeof detail === "string" && detail.trim()).map((detail, index) => /^(?:Correction of an earlier observation|Excluded from active summaries and charts)/.test(detail) ? <RecordText key={index}>{detail}</RecordText> : <RecordNarrative key={index} text={detail} label={`${item.title}${item.date ? `, ${displayDate(item.date)}` : ""}, detail ${index + 1}`} />)}
    </RecordTimelineEntry>)}</RecordTimeline> : <EmptyState className={events.length || term ? "border-t-0" : "mt-5"} icon={term ? Search : ClipboardList} title={term ? "No matching care records" : topic === "records" ? "No care events recorded yet" : topic === "goals" ? "No goals recorded yet" : topic === "clinical" ? "No clinical information recorded yet" : topic === "child" ? "No child contributions yet" : `No ${category.title.toLocaleLowerCase("en-AU")} records yet`} description={term ? "Try another type, title or detail, or clear your search to see this category's records." : topic === "records" ? "Start with an observation, a care event or something that matters to this child. Each record keeps its date and source." : topic === "goals" ? "Set a goal that matters to the child and family. Updates will stay alongside the original goal." : topic === "child" ? "Review participation settings before adding the child's perspective. Contributions keep their own date and source." : "Add the first record in this category. Its date, source and detail will appear together here."} action={term ? <Button variant="secondary" onClick={clearSearch}>Clear search</Button> : emptyAction} />}
    {matching.length > visible.length ? <div className="mt-5 border-t border-divider pt-5"><p className="text-sm text-text-secondary">{matching.length - visible.length} earlier care records are available.</p><Button className="mt-3" variant="secondary" onClick={() => setShowAll(true)}>Show all care records ({matching.length})</Button></div> : null}
    {categoryEvents.length ? <p className="mt-6 max-w-prose text-xs text-text-secondary">Recorded changes are descriptive and are not presented as proven treatment effects.</p> : null}
  </section>;
}

function careEvents(state: DemoState, patientId: string): CareEvent[] {
  const events: CareEvent[] = [
    ...(state.everydayObservations ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.observationDate, kind: "Everyday observation", displayKind: "Observation", title: observationTitle(item.category), metadata: `Reported by ${sentenceLabel(item.informant)}${item.supersedesId ? " · Corrected observation" : ""}`, recordDetails: [{ label: "Context", value: sentenceLabel(item.category || "everyday") }], details: [item.observation, item.version > 1 ? `Version ${item.version}` : "", item.supersedesId ? `Correction of an earlier observation.${item.correctionReason ? ` ${item.correctionReason}` : ""}` : ""], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...(state.clinicalReviews ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.reviewedOn, kind: "Clinical review", title: "Clinical review", details: [item.summary], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...(state.medicationEvents ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.occurredOn, kind: "Medication event", title: `${item.medicationName}: ${sentenceLabel(item.eventType).toLowerCase()}`, details: [
      [item.formulation, item.doseValue == null ? "" : `${item.doseValue} ${item.doseUnit}`, item.schedule].filter(Boolean).join(" · "),
      item.adherence ? `Reported adherence: ${item.adherence}` : "", item.reason,
    ], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...(state.interventionEvents ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.occurredOn, kind: "Intervention", title: item.title, recordDetails: [{ label: "Type", value: sentenceLabel(item.interventionType) }], details: [item.detail, item.endedOn ? `Ended ${displayDate(item.endedOn)}` : ""], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...(state.careActivityRecords ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.occurredOn, kind: "Service or support activity", title: item.title, metadata: sentenceLabel(item.status), informant: sentenceLabel(item.reportedBy), recordDetails: [{ label: "Activity", value: sentenceLabel(item.activityType) }], details: [item.detail, item.endedOn ? `Ended ${displayDate(item.endedOn)}` : ""], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...(state.clinicalInformationRecords ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.observedOn, kind: "Clinical information", title: item.title, metadata: `${sentenceLabel(item.status)}${item.setting ? ` · ${item.setting}` : ""}`, recordDetails: [{ label: "Type", value: clinicalRecordLabels[item.recordType] ?? sentenceLabel(item.recordType) }], details: [item.detail], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...(state.physicalHealthMeasurements ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.observedOn, kind: "Physical health", title: item.recordStatus === "entered_in_error" ? "Physical health record entered in error" : "Physical health recorded", details: [
      [item.heightCm == null ? "" : `${item.heightCm} cm`, item.weightKg == null ? "" : `${item.weightKg} kg`, item.systolicBp == null || item.diastolicBp == null ? "" : `${item.systolicBp}/${item.diastolicBp} mmHg`, item.heartRate == null ? "" : `${item.heartRate} bpm`, item.bmi == null ? "" : `BMI ${item.bmi}`].filter(Boolean).join(" · "),
      item.context,
      item.recordStatus === "entered_in_error" ? `Excluded from active summaries and charts.${item.correctionReason ? ` ${item.correctionReason}` : ""}${item.correctedAt ? ` Correction recorded ${displayDate(item.correctedAt)}.` : ""}` : "",
    ], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...(state.tolerabilityObservations ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.observedOn, kind: "Tolerability", title: item.symptom.trim() ? sentenceLabel(item.symptom) : `${sentenceLabel(item.observationKey ?? "tolerability")} observation`, details: [
      [sentenceLabel(item.informant), item.responseState ? `Response: ${sentenceLabel(item.responseState)}` : "", `Severity: ${sentenceLabel(item.severity)}`, item.impact ? `Impact: ${sentenceLabel(item.impact)}` : ""].filter(Boolean).join(" · "),
      item.treatmentContext, item.notes ?? "", item.isBaseline ? "Pre-treatment observation" : "",
    ], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...(state.sleepObservations ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.observedOn, kind: "Sleep observation", title: "Sleep observation", details: [
      `${sentenceLabel(item.informant)} · ${sentenceLabel(item.responseState)} · ${sentenceLabel(item.baselineStatus)}`,
      [item.sleepLatencyBand ? `Time to settle: ${sentenceLabel(item.sleepLatencyBand)}` : "", item.bedtime ? `Bedtime ${item.bedtime.slice(0, 5)}` : "", item.wakeTime ? `Wake time ${item.wakeTime.slice(0, 5)}` : ""].filter(Boolean).join(" · "), item.context,
    ], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
    ...(state.sleepDiaryEntries ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.diaryDate, kind: "Sleep diary", title: "Sleep diary night", details: [
      `${sentenceLabel(item.informant)} · ${sentenceLabel(item.responseState)}`,
      [item.bedtime ? `Bedtime ${item.bedtime.slice(0, 5)}` : "", item.sleepOnsetTime ? `Sleep onset ${item.sleepOnsetTime.slice(0, 5)}` : "", item.wakeTime ? `Wake time ${item.wakeTime.slice(0, 5)}` : "", item.nightWakings == null ? "" : `Night wakings ${item.nightWakings}`].filter(Boolean).join(" · "), item.daytimeImpact,
    ], source: "Sleep diary entry", sourceRecordKey: item.id })),
    ...(state.childStructuredContributions ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.observedOn, kind: "Child's contribution", title: sentenceLabel(item.category), details: [`Child · age ${item.ageAtContribution} · ${sentenceLabel(item.responseKind)}`, String(item.responseValue.text ?? item.responseValue.rating ?? "Structured response retained")], source: "Child contribution", sourceRecordKey: item.id })),
    ...(state.goalProgress ?? []).filter((item) => item.patientId === patientId).map((item) => {
      const goal = (state.personalisedGoals ?? []).find((goal) => goal.id === item.goalId);
      const author = item.sourceKind === "family_entry" ? "Family" : ["clinician_record", "clinician_entry"].includes(item.sourceKind) ? "Clinician" : sentenceLabel(item.sourceKind || "source_not_recorded");
      const display = goal ? displayGoalProgress(goal, item, author) : undefined;
      return { id: item.id, date: item.observedOn, kind: "Goal update", informant: ["family_entry", "clinician_record", "clinician_entry"].includes(item.sourceKind) ? author : undefined, title: goal?.title ?? "Goal update", details: display ? [display.primary, ...(display.note && display.note !== display.primary ? [display.note] : [])] : [item.note, `Stored value: ${JSON.stringify(item.value)}`], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey };
    }),
    ...(state.goalStatusEvents ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: item.createdAt, kind: "Goal status", title: (state.personalisedGoals ?? []).find((goal) => goal.id === item.goalId)?.title ?? "Goal status changed", details: [`${sentenceLabel(item.fromStatus)} to ${sentenceLabel(item.toStatus)}`, item.reason], source: "Goal status event", sourceRecordKey: item.id })),
    ...(state.personalisedGoals ?? []).filter((item) => item.patientId === patientId).map((item) => ({ id: item.id, date: null, kind: "Goal", title: item.title, goalId: item.id, details: [item.description, `Status: ${sentenceLabel(effectiveGoalStatus(state, item) ?? "not_recorded")}`, sentenceLabel(item.ownerType ?? "not_recorded"), item.targetDate ? `Target ${displayDate(item.targetDate)}` : ""], source: item.sourceKind, sourceRecordKey: item.sourceRecordKey })),
  ];
  return events.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
}

function eventTopic(kind: string): CareRecordTopic {
  if (kind === "Clinical information") return "clinical";
  if (kind === "Medication event") return "treatment";
  if (["Intervention", "Service or support activity", "Clinical review"].includes(kind)) return "interventions";
  if (kind === "Physical health") return "physical";
  if (kind === "Tolerability") return "tolerability";
  if (kind.startsWith("Sleep")) return "sleep";
  if (kind.startsWith("Goal")) return "goals";
  if (kind === "Child's contribution") return "child";
  return "records";
}

function observationTitle(category?: string): string {
  if (!category || category.toLocaleLowerCase("en-AU") === "everyday") return "Everyday observation";
  const context = sentenceLabel(category);
  return /\bobservation$/i.test(context) ? context : `${context} observation`;
}
