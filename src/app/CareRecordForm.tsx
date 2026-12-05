import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { provisionalTolerabilityDefinition } from "../domain/tolerability";
import { localCalendarDate } from "../domain/calendar-date";
import { Button } from "../ui/button";
import { Input, Textarea, Select, Checkbox } from "../ui/input";
import { FormField, FormIntro } from "../ui/form";
import { ModalActions } from "../ui/modal";
import { clinicalRecordLabels, clinicalRecordStatuses } from "./LongitudinalPanels";
import { useDemo } from "./use-demo";

export type CareRecordEntry = "medication" | "intervention" | "care_activity" | "clinical" | "physical" | "physical_schedule" | "tolerability" | "review_marker";

export const careRecordTitles: Record<CareRecordEntry, string> = {
  medication: "Record medication event",
  intervention: "Record intervention",
  care_activity: "Record service or support activity",
  clinical: "Add clinical information",
  physical: "Add physical health record",
  physical_schedule: "Configure monitoring requirement",
  tolerability: "Add structured tolerability observation",
  review_marker: "Record clinical review marker",
};

const successMessages: Record<CareRecordEntry, string> = {
  medication: "Medication event recorded with source provenance.",
  intervention: "Intervention event recorded with source provenance.",
  care_activity: "Care activity recorded with its reporter, status and source.",
  clinical: "Clinical information recorded with its selected status.",
  physical: "Physical health record saved. Valid raw measurements remain available when a growth reference cannot be calculated.",
  physical_schedule: "Physical health monitoring requirement configured.",
  tolerability: "Tolerability observation saved as a Threadline-authored structured observation.",
  review_marker: "Clinical review marker recorded. Changes since review will use this date.",
};

// Existing Worker and database recording bounds, not clinical thresholds.
const physicalFields = [
  { name: "height", label: "Height (cm)", min: 30, max: 250, step: "any" },
  { name: "weight", label: "Weight (kg)", min: 1, max: 300, step: "any" },
  { name: "systolic", label: "Systolic BP (mmHg)", min: 40, max: 260, step: "1" },
  { name: "diastolic", label: "Diastolic BP (mmHg)", min: 20, max: 180, step: "1" },
  { name: "heartRate", label: "Heart rate (bpm)", min: 20, max: 250, step: "1" },
] as const;

/** The existing clinical record contracts, presented one purpose at a time. */
export function CareRecordForm({ patientId, kind, onBusyChange, onSaved }: {
  patientId: string;
  kind: CareRecordEntry;
  onBusyChange?(busy: boolean): void;
  onSaved?(): void;
}) {
  const demo = useDemo();
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null);
  const [scheduleStatus, setScheduleStatus] = useState("");
  const [responseState, setResponseState] = useState("");
  const [dose, setDose] = useState("");
  const [unit, setUnit] = useState("");
  const [systolic, setSystolic] = useState("");
  const [diastolic, setDiastolic] = useState("");
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const today = localCalendarDate();
  useEffect(() => { if (notice?.failed) noticeRef.current?.focus(); }, [notice]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    function invalid(message: string) { setNotice({ text: message, failed: true }); }
    if (kind === "physical") {
      const recorded = physicalFields.filter((field) => text(data, field.name) !== "");
      if (!recorded.length) { invalid("Enter at least one physical measurement before saving."); return; }
      const outsideBounds = recorded.find((field) => {
        const value = Number(data.get(field.name));
        return !Number.isFinite(value) || value < field.min || value > field.max || (field.step === "1" && !Number.isInteger(value));
      });
      if (outsideBounds) { invalid(`Check ${outsideBounds.label.toLowerCase()} and enter a value within the supported recording limits.`); return; }
      if (Boolean(text(data, "systolic")) !== Boolean(text(data, "diastolic"))) { invalid("Enter both systolic and diastolic blood pressure, or leave both blank."); return; }
    }
    if (kind === "medication") {
      const rawDose = text(data, "dose");
      const doseUnit = text(data, "unit").trim();
      if (rawDose && (!Number.isFinite(Number(rawDose)) || Number(rawDose) <= 0)) { invalid("Enter a dose greater than zero, or leave the dose and unit blank."); return; }
      if (Boolean(rawDose) !== Boolean(doseUnit)) { invalid("Enter both the dose and its unit, or leave both blank."); return; }
    }
    busyRef.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setNotice(null);
    let saved = false;
    try {
      if (kind === "medication") {
        await demo.recordMedicationEvent({ patientId, eventType: text(data, "eventType"), medicationName: text(data, "name"), formulation: text(data, "formulation"), doseValue: data.get("dose") ? Number(data.get("dose")) : null, doseUnit: text(data, "unit"), schedule: text(data, "schedule"), adherence: text(data, "adherence") || null, reason: text(data, "reason"), occurredOn: text(data, "date") });
      } else if (kind === "physical") {
        await demo.recordPhysicalHealth({ patientId, observedOn: text(data, "date"), heightCm: numberOrNull(data, "height"), weightKg: numberOrNull(data, "weight"), systolicBp: numberOrNull(data, "systolic"), diastolicBp: numberOrNull(data, "diastolic"), heartRate: numberOrNull(data, "heartRate"), context: text(data, "context"), growth: {} });
      } else if (kind === "tolerability") {
        const answered = text(data, "responseState") === "answered";
        await demo.recordTolerability({ patientId, observationKey: text(data, "observationKey"), symptom: text(data, "symptom"), responseState: text(data, "responseState"), severity: answered ? text(data, "severity") : "not_known", impact: answered ? text(data, "impact") : "not_known", observedOn: text(data, "date"), informant: text(data, "informant"), treatmentContext: text(data, "context"), isBaseline: data.get("baseline") === "on", notes: text(data, "notes") });
      } else if (kind === "clinical") {
        const recordType = text(data, "recordType");
        await demo.recordClinicalInformation({ patientId, recordType, status: text(data, "status"), title: text(data, "title"), detail: text(data, "detail"), observedOn: text(data, "date"), setting: text(data, "setting"), structuredData: { provisionalConfiguration: true, interpretation: "none", externalConsentRecordOnly: recordType === "medication_consent" } });
      } else if (kind === "intervention") {
        await demo.recordInterventionEvent({ patientId, interventionType: text(data, "type"), title: text(data, "title"), detail: text(data, "detail"), occurredOn: text(data, "date") });
      } else if (kind === "review_marker") {
        await demo.recordClinicalReview({ patientId, reviewedOn: text(data, "date"), summary: text(data, "summary") });
      } else if (kind === "care_activity") {
        await demo.recordCareActivity({ patientId, activityType: text(data, "activityType"), title: text(data, "title"), status: text(data, "status"), occurredOn: text(data, "date"), reportedBy: demo.user?.role === "family" ? "parent" : text(data, "reportedBy"), detail: text(data, "detail") });
      } else {
        const selectedStatus = text(data, "scheduleStatus") as "scheduled" | "not_scheduled";
        await demo.configurePhysicalMonitoring({ patientId, measurementKey: text(data, "measurementKey"), scheduleStatus: selectedStatus, dueOn: selectedStatus === "scheduled" ? text(data, "dueOn") : null, rationale: text(data, "rationale") });
      }
      form.reset();
      setScheduleStatus("");
      setResponseState(""); setDose(""); setUnit(""); setSystolic(""); setDiastolic("");
      setNotice({ text: successMessages[kind], failed: false });
      saved = true;
    } catch (error) {
      setNotice({ text: `We could not confirm that this record was saved. Your entry is still here. ${error instanceof Error ? error.message : "The operation could not be completed."}`, failed: true });
    } finally {
      busyRef.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
    if (saved) onSaved?.();
  }

  const date = <Field name="date" label={kind === "review_marker" ? "Clinical review date" : "Date"} type="date" defaultValue={today} required />;
  let fields: ReactNode;
  if (kind === "medication") fields = <>
    <Field name="name" label="Medication name" required />
    <Field name="formulation" label="Formulation" />
    <Choice name="eventType" label="Event" options={["started", "dose_changed", "stopped", "adherence_report"]} />
    {date}
    <Field name="dose" label="Dose" type="number" min={0} value={dose} onChange={setDose} required={Boolean(unit.trim())} />
    <Field name="unit" label="Unit" value={unit} onChange={setUnit} required={Boolean(dose)} />
    <p className="text-sm text-text-secondary">If you record a dose, include its unit.</p>
    <Field name="schedule" label="Schedule" />
    <Field name="adherence" label="Reported adherence" />
    <Narrative name="reason" label="Reason or note" />
  </>;
  else if (kind === "physical") fields = <>
    {date}
    <Field name="context" label="Context" />
    <p className="text-sm text-text-secondary">Enter at least one measurement. Blood pressure needs both values.</p>
    <div className="grid gap-4 sm:grid-cols-2">{physicalFields.map((field) => <Field key={field.name} {...field} type="number" required={field.name === "systolic" ? Boolean(diastolic) : field.name === "diastolic" ? Boolean(systolic) : false} value={field.name === "systolic" ? systolic : field.name === "diastolic" ? diastolic : undefined} onChange={field.name === "systolic" ? setSystolic : field.name === "diastolic" ? setDiastolic : undefined} />)}</div>
  </>;
  else if (kind === "clinical") fields = <>
    <Choice name="recordType" label="Record type" options={Object.keys(clinicalRecordLabels)} labels={clinicalRecordLabels} />
    <Choice name="status" label="Recorded status" options={clinicalRecordStatuses} />
    <Field name="title" label="Concise record title" required />
    {date}
    <Field name="setting" label="Setting" />
    <Narrative name="detail" label="Factual detail" />
  </>;
  else if (kind === "intervention") fields = <>
    <Choice name="type" label="Intervention type" options={["school_adjustment", "psychological_support", "parent_support", "occupational_therapy", "environmental", "other"]} />
    <Field name="title" label="Title" required />
    <Narrative name="detail" label="Detail" />
    {date}
  </>;
  else if (kind === "care_activity") fields = <>
    <Choice name="activityType" label="Activity" options={["other_service", "school_holiday", "literacy_support", "psychoeducation", "parent_training"]} />
    <Field name="title" label="Title" required />
    <Choice name="status" label="Status" options={["planned", "offered", "in_progress", "completed", "declined", "not_applicable"]} />
    {date}
    {demo.user?.role !== "family" ? <Choice name="reportedBy" label="Reported by" options={["parent", "clinician"]} /> : null}
    <Narrative name="detail" label="Factual detail" />
  </>;
  else if (kind === "tolerability") fields = <>
    <Choice name="observationKey" label="Observation" options={provisionalTolerabilityDefinition.observationTypes.filter((item) => item !== "sleep")} />
    <Choice name="responseState" label="Response state" options={provisionalTolerabilityDefinition.responseStates} value={responseState} onChange={setResponseState} />
    <Field name="symptom" label="Reported symptom or observation" required={responseState === "answered"} />
    <fieldset hidden={responseState !== "answered"} disabled={responseState !== "answered"} className="min-w-0 space-y-5">
      <Choice name="severity" label="Severity when answered" options={provisionalTolerabilityDefinition.severityResponses} required={responseState === "answered"} />
      <Choice name="impact" label="Reported impact" options={provisionalTolerabilityDefinition.impactResponses} required={responseState === "answered"} />
    </fieldset>
    {responseState && responseState !== "answered" ? <p className="text-sm text-text-secondary">Severity and impact will be recorded as not known.</p> : null}
    <Choice name="informant" label="Informant" options={["parent", "teacher", "child", "clinician"]} />
    {date}
    <Field name="context" label="Treatment context" />
    <Narrative name="notes" label="Factual notes" />
    <label className="flex min-h-11 items-center gap-3 text-sm text-heading"><Checkbox name="baseline"  />Pre-treatment observation</label>
  </>;
  else if (kind === "review_marker") fields = <>{date}<Narrative name="summary" label="Factual review note" /></>;
  else fields = <>
    <Choice name="measurementKey" label="Measurement" options={["height", "weight", "blood_pressure", "heart_rate"]} />
    <Choice name="scheduleStatus" label="Schedule" options={["scheduled", "not_scheduled"]} value={scheduleStatus} onChange={setScheduleStatus} />
    <Field name="dueOn" label="Due date when scheduled" type="date" required={scheduleStatus === "scheduled"} />
    <Narrative name="rationale" label="Clinician rationale" />
  </>;

  return <form id={formId} onSubmit={submit} onInput={() => { if (notice?.failed) setNotice(null); }} className="flex flex-col gap-5">
    <FormIntro />
    <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">{fields}<p className="max-w-prose text-xs leading-5 text-text-secondary">{boundary(kind)}</p><ModalActions busy={busy}><Button type="submit" form={formId} disabled={busy}>{busy ? "Saving..." : "Save record"}</Button></ModalActions></fieldset>
    {notice ? <p ref={noticeRef} tabIndex={-1} role={notice.failed ? "alert" : "status"} className={`rounded-xl p-4 text-sm ${notice.failed ? "bg-error-light text-error" : "bg-success-light text-success"}`}>{notice.text}</p> : null}
  </form>;
}

function Field({ name, label, type = "text", defaultValue, required = false, value, onChange, min, max, step }: { name: string; label: string; type?: string; defaultValue?: string; required?: boolean; value?: string; onChange?(value: string): void; min?: number; max?: number; step?: string }) {
  return <FormField label={label} required={required}><Input name={name} type={type} min={min} max={max} step={type === "number" ? step ?? "any" : undefined} inputMode={type === "number" ? step === "1" ? "numeric" : "decimal" : undefined} defaultValue={defaultValue} value={value} onChange={onChange ? (event) => onChange(event.target.value) : undefined} required={required} /></FormField>;
}
function Narrative({ name, label }: { name: string; label: string }) {
  return <FormField label={label}><Textarea name={name} /></FormField>;
}
function Choice({ name, label, options, labels, value, onChange, required = true }: { name: string; label: string; options: readonly string[]; labels?: Record<string, string>; value?: string; onChange?(value: string): void; required?: boolean }) {
  return <FormField label={label} required={required}><Select name={name} defaultValue={value === undefined ? "" : undefined} value={value} onChange={onChange ? (event) => onChange(event.target.value) : undefined} required={required}><option value="" disabled>Choose {label.toLocaleLowerCase("en-AU")}</option>{options.map((option) => <option key={option} value={option}>{labels?.[option] ?? option.replaceAll("_", " ")}</option>)}</Select></FormField>;
}
function text(data: FormData, name: string) { return String(data.get(name) ?? ""); }
function numberOrNull(data: FormData, name: string) { const value = data.get(name); return value === null || value === "" ? null : Number(value); }
function boundary(kind: CareRecordEntry) {
  if (kind === "clinical") return "Medication consent records confirm an external consent process only. Review checks record completion or clinician judgement without creating an automated recommendation.";
  if (kind === "physical") return "Age and BMI are calculated at the database boundary. Centiles appear only with verified server-controlled provenance. Raw measurements remain available. No thresholds or clinical interpretation are applied.";
  if (kind === "tolerability") return `Use the dedicated Sleep record for sleep observations. ${provisionalTolerabilityDefinition.displayName} version ${provisionalTolerabilityDefinition.version} is not a validated side-effect scale. Missing responses remain explicit. No medication causality, urgency or treatment recommendation is inferred.`;
  if (kind === "care_activity") return "This records a reported activity. It does not generate a treatment recommendation.";
  if (kind === "review_marker") return "This records a dated clinical review marker. The existing review workflow remains available in Reviews.";
  return "A factual record only. Threadline does not diagnose, prescribe or recommend treatment.";
}
