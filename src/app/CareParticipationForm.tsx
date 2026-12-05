import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "../ui/button";
import { Input, Select, Textarea } from "../ui/input";
import { FormField, FormIntro } from "../ui/form";
import { ModalActions } from "../ui/modal";
import { useDemo } from "./use-demo";

export type CareParticipationEntry = "sleep" | "sleep_diary" | "sleep_activation" | "child_settings" | "child_contribution";

export function CareParticipationForm({ patientId, kind, onBusyChange, onSaved }: {
  patientId: string;
  kind: CareParticipationEntry;
  onBusyChange?(busy: boolean): void;
  onSaved?(): void;
}) {
  const demo = useDemo();
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [responseKind, setResponseKind] = useState("");
  const [childResponses, setChildResponses] = useState<Record<string, string>>({});
  const childResponse = childResponses[responseKind] ?? "";
  const [responseState, setResponseState] = useState("");
  const [validationError, setValidationError] = useState("");
  const busyCallback = useRef(onBusyChange);
  busyCallback.current = onBusyChange;
  useEffect(() => () => { busyCallback.current?.(false); }, []);
  const patient = demo.state.patients.find((item) => item.id === patientId);
  const profile = demo.state.childParticipationProfiles.find((item) => item.patientId === patientId);
  const activeDiary = demo.state.sleepLayerActivations.find((item) => item.patientId === patientId && item.layerKey === "seven_night_diary" && item.status === "active");
  const clinician = demo.user?.role === "clinician";
  const family = demo.user?.role === "family";
  const childEntry = kind === "child_settings" || kind === "child_contribution";
  const unavailable = !patient || (!clinician && !family) ? "This record is unavailable. Return to the child's available records to continue."
    : (childEntry || kind === "sleep_activation") && !clinician ? "A clinician must record this information."
      : childEntry && patient.age >= 18 ? "This provisional child-participation pathway is limited to patients under 18."
        : kind === "sleep_diary" && !activeDiary ? "An active seven-night diary is required before recording a diary night."
          : kind === "sleep_activation" && activeDiary ? "A seven-night diary is already active. You can record a night in the existing diary."
            : kind === "child_contribution" && (profile?.status !== "enabled" || profile.assentStatus !== "agreed") ? "Enabled participation and recorded child assent are required before adding a contribution. Review participation settings first."
              : "";
  const reporting = () => clinician ? <Choice name="informant" label="Informant" values={["parent", "child", "clinician"]} /> : null;
  const date = (label: string, name = "date") => <Field name={name} label={label} type="date" required />;
  function saving(value: boolean) { setBusy(value); busyCallback.current?.(value); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || unavailable) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    setValidationError("");
    if (kind === "child_contribution") {
      const responseKind = String(data.get("responseKind"));
      const raw = String(data.get("response") ?? "").trim();
      if (!["rating", "short_text"].includes(responseKind)) { setValidationError("Choose an available response type."); return; }
      if (responseKind === "rating" && (!raw || !Number.isFinite(Number(raw)) || Number(raw) < 0 || Number(raw) > 10)) { setValidationError("Enter a rating from 0 to 10."); return; }
    }
    let acknowledged = false;
    saving(true); setNotice(""); setUnconfirmed(false);
    try {
      if (kind === "sleep") {
        const answered = String(data.get("responseState")) === "answered";
        await demo.recordSleepObservation({ patientId, observedOn: String(data.get("date")), informant: family ? "parent" : String(data.get("informant")), responseState: String(data.get("responseState")), sleepLatencyBand: answered ? value(data, "latency") : null, bedtime: answered ? value(data, "bedtime") : null, wakeTime: answered ? value(data, "wakeTime") : null, context: String(data.get("context") ?? ""), baselineStatus: String(data.get("baselineStatus") ?? "not_baseline") });
      } else if (kind === "sleep_activation") {
        await demo.activateSleepLayer({ patientId, layerKey: "seven_night_diary", activatedOn: String(data.get("activatedOn")), dueOn: value(data, "dueOn"), rationale: String(data.get("rationale")) });
      } else if (kind === "sleep_diary") {
        if (!activeDiary) return;
        const answered = String(data.get("responseState")) === "answered";
        await demo.recordSleepDiaryEntry({ activationId: activeDiary.id, diaryDate: String(data.get("date")), responseState: String(data.get("responseState")), bedtime: answered ? value(data, "bedtime") : null, sleepOnsetTime: answered ? value(data, "sleepOnset") : null, wakeTime: answered ? value(data, "wakeTime") : null, nightWakings: answered ? optionalNumber(data, "nightWakings") : null, daytimeImpact: String(data.get("daytimeImpact") ?? ""), informant: family ? "parent" : String(data.get("informant")) });
      } else if (kind === "child_settings") {
        await demo.configureChildParticipation({ patientId, status: String(data.get("status")), participationMode: String(data.get("mode")), guardianAuthority: String(data.get("guardianAuthority")), assentStatus: String(data.get("assent")), confidentialityScope: "shared_with_care_team" });
      } else {
        const selectedKind = String(data.get("responseKind"));
        const raw = String(data.get("response"));
        await demo.recordChildContribution({ patientId, observedOn: String(data.get("date")), category: String(data.get("category")), responseKind: selectedKind, responseValue: selectedKind === "rating" ? { rating: Number(raw), scale: "0_to_10" } : { text: raw } });
      }
      setSaved(true); setNotice(savedMessage(kind)); form.reset(); acknowledged = true;
    } catch (cause) {
      setUnconfirmed(true);
      setNotice(`The save could not be confirmed: ${message(cause)} Your input is still here. Refresh the record before trying again.`);
    } finally { saving(false); }
    if (acknowledged) onSaved?.();
  }

  async function refreshRecord() {
    saving(true);
    try { await demo.refresh(); setNotice("Record refreshed. Check the record before submitting this entry again."); }
    catch (cause) { setNotice(`The record could not be refreshed: ${message(cause)} Your input is still here.`); }
    finally { saving(false); }
  }

  if (unavailable) return <div className="flex flex-col gap-3"><h3 className="font-semibold text-heading">This entry is unavailable</h3><p className="max-w-prose text-sm text-text-secondary">{unavailable}</p><Limit kind={kind} /></div>;
  return <div>
    <form id={formId} onSubmit={submit} onChange={() => setValidationError("")} hidden={saved}>
      <FormIntro className="mb-5">Fields marked Required must be completed. Choose each response explicitly.</FormIntro>
      <fieldset disabled={busy} className="flex flex-col gap-5">
        {kind === "sleep" ? <>
          <div className="grid gap-4 sm:grid-cols-2">{date("Observation date")}<Choice name="responseState" label="Response" values={responseStates} value={responseState} onChange={setResponseState} /></div>
          <fieldset hidden={responseState !== "answered"} disabled={responseState !== "answered"} className="min-w-0 space-y-5">
            <Choice name="latency" label="Time to settle" values={["not_known", "under_15_minutes", "15_to_30_minutes", "31_to_60_minutes", "over_60_minutes"]} required={responseState === "answered"} />
            <div className="grid gap-4 sm:grid-cols-2"><Field name="bedtime" label="Bedtime, if known" type="time" /><Field name="wakeTime" label="Wake time, if known" type="time" /></div>
          </fieldset>
          {responseState && responseState !== "answered" ? <p className="text-sm text-text-secondary">Sleep timing is not required for this response and will remain unrecorded.</p> : null}
          {clinician ? <div className="grid gap-4 sm:grid-cols-2">{reporting()}<Choice name="baselineStatus" label="Baseline status" values={["not_baseline", "historical_unconfirmed", "confirmed_treatment_baseline"]} /></div> : null}
          <Narrative name="context" label="Factual context" />
        </> : null}
        {kind === "sleep_activation" ? <>
          <div className="grid gap-4 sm:grid-cols-2">{date("Start date", "activatedOn")}<Field name="dueOn" label="Due date" type="date" /></div>
          <Narrative name="rationale" label="Clinician rationale" required />
        </> : null}
        {kind === "sleep_diary" ? <>
          <div className="grid gap-4 sm:grid-cols-2">{date("Diary date")}<Choice name="responseState" label="Response" values={responseStates} value={responseState} onChange={setResponseState} /></div>
          <fieldset hidden={responseState !== "answered"} disabled={responseState !== "answered"} className="grid min-w-0 gap-4 sm:grid-cols-2"><Field name="bedtime" label="Bedtime" type="time" /><Field name="sleepOnset" label="Sleep onset" type="time" /><Field name="wakeTime" label="Wake time" type="time" /><Field name="nightWakings" label="Night wakings" type="number" /></fieldset>
          <Narrative name="daytimeImpact" label="Reported daytime impact" />{reporting()}
        </> : null}
        {kind === "child_settings" ? <>
          <div className="grid gap-4 sm:grid-cols-2"><Choice name="status" label="Status" values={["enabled", "paused", "withdrawn"]} defaultValue={profile?.status} /><Choice name="mode" label="Mode" values={["clinician_facilitated", "guardian_facilitated"]} defaultValue={profile?.participationMode} /><Choice name="guardianAuthority" label="Guardian authority" values={["confirmed", "not_required", "withdrawn", "not_recorded"]} defaultValue={profile?.guardianAuthority} /><Choice name="assent" label="Child assent" values={["agreed", "declined", "withdrawn", "not_applicable", "not_recorded"]} defaultValue={profile?.assentStatus} /></div>
        </> : null}
        {kind === "child_contribution" ? <>
          {date("Date")}<Choice name="category" label="Topic" values={["what_matters", "what_helps", "daily_functioning", "school_experience", "friendships", "wellbeing", "sleep", "treatment_experience", "goal_priority"]} />
          <FormField label="Response type" required><Select name="responseKind" value={responseKind} onChange={(event) => setResponseKind(["rating", "short_text"].includes(event.target.value) ? event.target.value : "")} required className={selectClass}><option value="" disabled>Choose a response type</option><option value="rating">Rating</option><option value="short_text" disabled={profile?.participationMode !== "clinician_facilitated"}>Short text</option><option value="choice" disabled>Choice (not available)</option></Select></FormField>
          {responseKind ? <FormField label="Child's response" required>{responseKind === "short_text" ? <Textarea name="response" value={childResponse} onChange={(event) => setChildResponses((previous) => ({ ...previous, [responseKind]: event.target.value }))} required className="mt-2" /> : <Input name="response" type="number" min={0} max={10} step="any" inputMode="decimal" value={childResponse} onChange={(event) => setChildResponses((previous) => ({ ...previous, [responseKind]: event.target.value }))} required aria-describedby="child-rating-help" className="mt-2" />}</FormField> : null}
          {responseKind === "rating" ? <p id="child-rating-help" className="text-sm text-text-secondary">Enter a rating from 0 to 10.</p> : null}
          {profile?.participationMode !== "clinician_facilitated" ? <p className="text-xs text-text-secondary">Short text is limited to clinician-facilitated participation.</p> : null}
        </> : null}
        <Limit kind={kind} />
        {!saved ? <ModalActions busy={busy}><Button type="submit" form={formId} disabled={busy}>{busy ? "Saving..." : saveLabel(kind)}</Button></ModalActions> : null}
      </fieldset>
      {validationError ? <p role="alert" className="mt-4 text-sm text-error">{validationError}</p> : null}
    </form>
    {notice ? <p role={unconfirmed ? "alert" : "status"} className={`mt-5 rounded-xl p-4 text-sm ${unconfirmed ? "bg-error-light text-error" : "bg-success-light text-success"}`}>{notice}</p> : null}
    {unconfirmed ? <Button variant="secondary" className="mt-3" disabled={busy} onClick={() => void refreshRecord()}>Refresh record</Button> : null}
  </div>;
}

const responseStates = ["answered", "not_observed", "not_sure", "declined", "not_applicable"];
const selectClass = "mt-2 min-h-11 w-full rounded-xl border border-field bg-surface px-3 font-normal";
function Field({ name, label, type = "text", required = false }: { name: string; label: string; type?: string; required?: boolean }) { return <FormField label={label} required={required}><Input name={name} type={type} required={required} min={type === "number" ? 0 : undefined} step={type === "number" ? 1 : undefined} inputMode={type === "number" ? "numeric" : undefined} /></FormField>; }
function Narrative({ name, label, required = false }: { name: string; label: string; required?: boolean }) { return <FormField label={label} required={required}><Textarea name={name} required={required} /></FormField>; }
function Choice({ name, label, values, defaultValue = "", value, onChange, required = true }: { name: string; label: string; values: string[]; defaultValue?: string; value?: string; onChange?(value: string): void; required?: boolean }) { return <FormField label={label} required={required}><Select name={name} defaultValue={value === undefined ? values.includes(defaultValue) ? defaultValue : "" : undefined} value={value} onChange={onChange ? (event) => onChange(event.target.value) : undefined} required={required}><option value="" disabled>Choose {label.toLowerCase()}</option>{values.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}</Select></FormField>; }
function Limit({ kind }: { kind: CareParticipationEntry }) { return <p className="max-w-prose text-xs leading-5 text-text-secondary">{kind.startsWith("child") ? "Remote child collection and restricted questionnaire content are disabled. A child may decline or withdraw. This provisional workflow requires clinical, consent and privacy review before real-world use." : "Sleep records are descriptive. Threadline does not diagnose a sleep condition, attribute a change to medication, or recommend treatment. PROMIS and CSHQ remain metadata-only shells pending rights, scoring validation and clinical approval."}</p>; }
function value(data: FormData, key: string) { const raw = data.get(key); return raw ? String(raw) : null; }
function optionalNumber(data: FormData, key: string) { const raw = data.get(key); return raw === null || raw === "" ? null : Number(raw); }
function saveLabel(kind: CareParticipationEntry) { return ({ sleep: "Save observation", sleep_activation: "Activate diary", sleep_diary: "Save diary night", child_settings: "Save settings", child_contribution: "Save child contribution" })[kind]; }
function savedMessage(kind: CareParticipationEntry) { return ({ sleep: "Sleep observation saved with its date, source and response state.", sleep_activation: "Seven-night diary activated. Questionnaire shells remain unavailable.", sleep_diary: "Diary night saved. Missing fields remain missing and are not treated as zero.", child_settings: "Child participation settings saved. Remote collection remains disabled.", child_contribution: "Child contribution saved separately from adult reports." })[kind]; }
function message(cause: unknown) { return cause instanceof Error ? cause.message : "The operation could not be completed."; }
