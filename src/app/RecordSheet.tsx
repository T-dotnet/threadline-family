import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "../ui/button";
import { Input, Select, Textarea } from "../ui/input";
import { useDemo } from "./use-demo";
import { localCalendarDate } from "../domain/calendar-date";
import { Modal, ModalActions } from "../ui/modal";
import { FormField, FormIntro } from "../ui/form";

export type RecordKind = "treatment" | "side_effects" | "physical" | "clinical" | "intervention" | "observation" | "goal";

export function RecordSheet({ patientId, kind, onClose }: { patientId: string; kind: RecordKind; onClose(): void }) {
  const demo = useDemo();
  const formId = useId();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const savedNotice = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (saved) savedNotice.current?.focus(); }, [saved]);
  const [treatmentType, setTreatmentType] = useState("started");
  const today = localCalendarDate();
  const current = [...demo.state.medicationEvents].filter((item) => item.patientId === patientId).sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))[0];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    const form = event.currentTarget; const data = new FormData(form); setBusy(true); setUnconfirmed(false); setNotice("Saving...");
    try {
      if (kind === "treatment") {
        const eventType = String(data.get("eventType"));
        const medicationName = String(data.get("medicationName"));
        const formulation = String(data.get("formulation") ?? "");
        const doseEntry = data.get("doseValue");
        const doseValue = doseEntry === null || doseEntry === "" ? null : Number(doseEntry);
        const doseUnit = String(data.get("doseUnit") ?? "");
        const schedule = String(data.get("schedule") ?? "");
        if (eventType === "dose_changed" && current && medicationName === current.medicationName && formulation === current.formulation && doseValue === current.doseValue && doseUnit === current.doseUnit && schedule === current.schedule) throw new Error("Change at least one detail to save");
        await demo.recordMedicationEvent({ patientId, eventType, medicationName, formulation, doseValue, doseUnit, schedule, adherence: data.get("adherence") ? String(data.get("adherence")) : null, reason: String(data.get("reason") ?? ""), occurredOn: String(data.get("date")) });
      } else if (kind === "side_effects") {
        await demo.recordTolerability({ patientId, observationKey: String(data.get("observationKey")), symptom: String(data.get("symptom")), responseState: "answered", severity: String(data.get("severity")), impact: String(data.get("impact")), observedOn: String(data.get("date")), informant: String(data.get("informant")), treatmentContext: String(data.get("context")), notes: String(data.get("notes")) });
      } else if (kind === "physical") {
        await demo.recordPhysicalHealth({ patientId, observedOn: String(data.get("date")), heightCm: numberOrNull(data, "height"), weightKg: numberOrNull(data, "weight"), systolicBp: numberOrNull(data, "systolic"), diastolicBp: numberOrNull(data, "diastolic"), heartRate: numberOrNull(data, "heartRate"), context: String(data.get("context")), growth: {} });
      } else if (kind === "clinical") {
        await demo.recordClinicalInformation({ patientId, recordType: String(data.get("recordType")), status: String(data.get("status")), title: String(data.get("title")), detail: String(data.get("detail")), observedOn: String(data.get("date")), setting: String(data.get("setting")), structuredData: { interpretation: "none" } });
      } else if (kind === "intervention") {
        await demo.recordInterventionEvent({ patientId, interventionType: String(data.get("interventionType")), title: String(data.get("title")), detail: String(data.get("detail")), occurredOn: String(data.get("date")) });
      } else if (kind === "observation") {
        await demo.recordObservation({ patientId, category: String(data.get("category")), observationDate: String(data.get("date")), observation: String(data.get("observation")), informant: demo.user?.role === "family" ? "parent" : String(data.get("informant")) });
      } else {
        await demo.createPersonalisedGoal({ patientId, title: String(data.get("title")), description: String(data.get("description")), measurementType: String(data.get("measurementType")), unit: String(data.get("unit")), targetDate: String(data.get("targetDate")) || null });
      }
      setDirty(false); setSaved(true); setNotice("Saved to the child's record."); form.reset();
    } catch (error) { setUnconfirmed(true); setNotice(`We could not confirm the save. Your entry is still here. Check the refreshed record before submitting again. ${error instanceof Error ? error.message : "The operation could not be completed."}`); }
    finally { busyRef.current = false; setBusy(false); }
  }
  async function refreshRecord() {
    setBusy(true);
    try { await demo.refresh(); setNotice("Record refreshed. Check the record before submitting this entry again. Your input is still here."); }
    catch (error) { setNotice(`The record could not be refreshed. Your input is still here. ${error instanceof Error ? error.message : "Try again later."}`); }
    finally { setBusy(false); }
  }
  return <Modal title={title(kind)} context={demo.state.patients.find((item) => item.id === patientId)?.givenName} closeLabel="Close record sheet" initialFocusSelector={kind === "observation" ? '[name="observation"]' : undefined} busy={busy} dirty={dirty} onClose={onClose}>
      <div hidden={saved}>
        {kind === "treatment" && current ? <div className="mt-5 rounded-xl bg-workspace-bg p-4 text-sm"><strong>Current recorded treatment</strong><p className="mt-1 text-text-secondary">{current.medicationName} {current.doseValue ?? ""} {current.doseUnit} {current.schedule}</p></div> : null}
        <FormIntro />
        <form id={formId} onSubmit={submit} onChange={() => setDirty(true)} className="mt-5 space-y-5"><fieldset disabled={busy} className="space-y-5">{fields(kind, today, current, treatmentType, setTreatmentType)}{!saved ? <ModalActions busy={busy}><Button type="submit" form={formId} disabled={busy}>{busy ? "Saving..." : "Save record"}</Button></ModalActions> : null}</fieldset></form>
        {kind === "physical" || kind === "treatment" ? <p className="mt-5 text-xs text-text-secondary">Physical checks will be updated from the existing monitoring rules.</p> : null}
      </div>
      {notice ? <p ref={savedNotice} tabIndex={saved ? -1 : undefined} role={unconfirmed ? "alert" : "status"} className={`mt-5 rounded-xl p-3 text-sm ${unconfirmed ? "bg-error-light text-error" : "bg-success-light text-success"}`}>{notice}</p> : null}
      {unconfirmed ? <Button className="mt-3" variant="secondary" disabled={busy} onClick={() => void refreshRecord()}>Refresh record</Button> : null}
      {saved ? <ModalActions cancelLabel={null}><Button onClick={onClose}>Done</Button></ModalActions> : null}
  </Modal>;
}

function fields(kind: RecordKind, today: string, current: ReturnType<typeof useDemo>["state"]["medicationEvents"][number] | undefined, treatmentType: string, setTreatmentType: (value: string) => void) {
  const date = <Field key="date" name="date" label={kind === "treatment" ? "Takes effect from" : "Date"} type="date" defaultValue={today} required />;
  if (kind === "treatment") { const changed = treatmentType === "dose_changed"; const stopped = treatmentType === "stopped"; const adherence = treatmentType === "adherence_report"; return <><FormField label="What happened" required><Select required name="eventType" value={treatmentType} onChange={(event) => setTreatmentType(event.target.value)} className="mt-2"><option value="started">Started</option><option value="dose_changed">Changed</option><option value="stopped">Stopped</option><option value="adherence_report">Adherence</option></Select></FormField><div key={treatmentType} className="space-y-5"><Field name="medicationName" label="Medication" defaultValue={changed || stopped || adherence ? current?.medicationName : undefined} required /><Field name="formulation" label="Formulation" defaultValue={changed || stopped || adherence ? current?.formulation : undefined} />{!stopped && !adherence ? <><div className="grid grid-cols-2 gap-3"><Field name="doseValue" label="Dose" type="number" defaultValue={changed ? current?.doseValue?.toString() : undefined} /><Field name="doseUnit" label="Unit" defaultValue={changed ? current?.doseUnit : undefined} /></div><Field name="schedule" label="Schedule" defaultValue={changed ? current?.schedule : undefined} /></> : null}{adherence ? <Field name="adherence" label="Reported adherence" required /> : null}<Field name="reason" label={stopped ? "Reason for stopping" : "Reason"} required={stopped} />{date}</div></>; }
  if (kind === "side_effects") return <><Field name="symptom" label="What was noticed?" required /><LabeledSelect name="observationKey" label="Area" options={[["appetite","Appetite"],["sleep","Sleep"],["headache","Headache"],["mood","Mood"],["other","Other"]]} /><LabeledSelect name="severity" label="Severity" options={[["none","None"],["mild","Mild"],["moderate","Moderate"],["marked","Marked"],["not_known","Not known"]]} /><LabeledSelect name="impact" label="Impact" options={[["none","None"],["mild","Mild"],["moderate","Moderate"],["marked","Marked"],["not_known","Not known"]]} /><LabeledSelect name="informant" label="Reported by" options={[["parent","Parent"],["teacher","Teacher"],["child","Child"],["clinician","Clinician"]]} /><Field name="context" label="Treatment context" /><Field name="notes" label="Notes" />{date}</>;
  if (kind === "physical") return <><div className="grid grid-cols-2 gap-3"><Field name="height" label="Height (cm)" type="number" /><Field name="weight" label="Weight (kg)" type="number" /><Field name="systolic" label="Systolic BP" type="number" /><Field name="diastolic" label="Diastolic BP" type="number" /><Field name="heartRate" label="Heart rate" type="number" /></div><Field name="context" label="Context" />{date}</>;
  if (kind === "clinical") return <><LabeledSelect name="recordType" label="Information type" options={[["assessment_coverage","Assessment coverage"],["diagnosis_history","Diagnosis history"],["school_performance","School performance"],["daily_functioning","Daily functioning"]]} /><LabeledSelect name="status" label="Status" options={[["confirmed","Confirmed"],["reported","Reported"],["unknown","Unknown"],["not_applicable","Not applicable"]]} /><Field name="title" label="Title" required /><Field name="detail" label="Detail" /><Field name="setting" label="Setting" />{date}</>;
  if (kind === "intervention") return <><Field name="interventionType" label="Type" required /><Field name="title" label="Intervention or service" required /><Field name="detail" label="Detail" />{date}</>;
  if (kind === "observation") return <><Field name="category" label="Category" defaultValue="everyday" /><Field name="observation" label="What was noticed?" required /><LabeledSelect name="informant" label="Noticed by" options={[["parent","Parent"],["teacher","Teacher"],["child","Child"],["clinician","Clinician"]]} />{date}</>;
  return <><Field name="title" label="Goal" required /><Field name="description" label="What would make a difference?" /><LabeledSelect name="measurementType" label="How to keep track" options={[["qualitative","In our own words"],["numeric","With a number"],["milestone","A milestone"]]} /><Field name="unit" label="Unit, if using a number" /><Field name="targetDate" label="Target date" type="date" /></>;
}

function Field({ name, label, type = "text", defaultValue, required = false }: { name: string; label: string; type?: string; defaultValue?: string; required?: boolean }) {
  const multiline = ["observation", "notes", "detail", "description"].includes(name);
  return <FormField label={label} required={required}>{multiline ? <Textarea name={name} defaultValue={defaultValue} required={required} /> : <Input name={name} type={type} defaultValue={defaultValue} required={required} />}</FormField>;
}
function LabeledSelect({ name, label, options }: { name: string; label: string; options: readonly (readonly [string,string])[] }) { return <FormField label={label} required><Select name={name} required defaultValue=""><option value="" disabled>Choose an option</option>{options.map(([value,text]) => <option key={value} value={value}>{text}</option>)}</Select></FormField>; }
function numberOrNull(data: FormData, key: string) { const value = data.get(key); return value === null || value === "" ? null : Number(value); }
function title(kind: RecordKind) { return ({ treatment: "Treatment change", side_effects: "Side effects", physical: "Physical health", clinical: "Clinical information", intervention: "Intervention or service", observation: "Observation", goal: "Goal" })[kind]; }
