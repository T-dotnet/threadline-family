import { EmptyState } from "../ui/section";
import { Input, Select } from "../ui/input";
import { useId, useRef, useState, type FormEvent } from "react";
import type { Informant } from "../domain/instrument";
import { localCalendarDate, localDateAfterDays } from "../domain/calendar-date";
import { Button } from "../ui/button";
import { FormField, FormIntro } from "../ui/form";
import { ModalActions } from "../ui/modal";
import { useDemo } from "./use-demo";

type Cadence = "ad_hoc" | "review" | "monthly" | "quarterly";

export function AddMeasureForm({ patientId, onBusyChange, onSaved, actionsActive = true }: {
  patientId: string; onBusyChange(busy: boolean): void; onSaved(message: string): void; actionsActive?: boolean;
}) {
  const demo = useDemo();
  const formId = useId();
  const { state } = demo;
  const definitions = state.instrumentDefinitions.filter((item) => item.isActive);
  const [definitionId, setDefinitionId] = useState("");
  const [selectedInformant, setSelectedInformant] = useState<Informant>("parent");
  const [cadence, setCadence] = useState<Cadence>("monthly");
  const [requestType, setRequestType] = useState<"plan" | "ad_hoc" | "review">("plan");
  const [dueDate, setDueDate] = useState(() => localDateAfterDays(7));
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState("");
  const definition = definitions.find((item) => item.id === definitionId) ?? definitions[0];
  const informants = definition?.definition.eligibleInformants ?? [];
  const informant = informants.includes(selectedInformant) ? selectedInformant : informants[0];
  const plan = state.measurementPlans.find((item) => item.patientId === patientId);
  const recurringAvailable = Boolean(plan && plan.status !== "completed");
  const action = requestType === "plan" && !recurringAvailable ? "ad_hoc" : requestType;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const enteredDueDate = String(new FormData(event.currentTarget).get("dueDate") ?? "");
    if (saving.current || !definition || !informant || (action === "plan" && (!plan || plan.status === "completed"))) return;
    saving.current = true; setBusy(true); onBusyChange(true); setError("");
    let message = "";
    try {
      if (action === "plan") {
        await demo.configureMeasurementPlanItem(plan!.id, definition.id, informant, cadence);
        message = `${definition.displayName} was added to the plan for ${label(informant)} reporting.`;
      } else {
        await demo.issueMeasurementRequest({ patientId, definitionId: definition.id, informant, dueDate: enteredDueDate, requestKind: action });
        message = `${definition.displayName} ${action === "review" ? "review" : "one-off"} request issued for ${label(informant)} reporting.`;
      }
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The operation could not be completed."); }
    finally { saving.current = false; setBusy(false); onBusyChange(false); }
    if (message) onSaved(message);
  }

  if (!definition) return <div role="status"><EmptyState compact className="border-t-0" title="No active measure definitions are available." description="A questionnaire can be requested after an active, permitted measure definition is available." /></div>;

  return <form id={formId} onSubmit={save}><fieldset disabled={busy} className="min-w-0 space-y-5">
    <FormIntro>Choose an active governed definition and keep each informant on a separate schedule and trajectory.</FormIntro>
    <div className="space-y-5">
      <FormField label="Request type" required>
        <Select required value={action} onChange={(event) => setRequestType(event.target.value as typeof requestType)}>
          <option value="plan" disabled={!recurringAvailable}>Recurring plan</option>
          <option value="ad_hoc">One-off request</option>
          <option value="review">Review request</option>
        </Select>
      </FormField>
      <FormField label="Measure" required>
        <Select required className="mt-2" value={definition.id} onChange={(event) => {
          const next = definitions.find((item) => item.id === event.target.value);
          setDefinitionId(event.target.value); setSelectedInformant(next?.definition.eligibleInformants[0] ?? "parent");
        }}>{definitions.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}</Select>
      </FormField>
      <FormField label="Person reporting" required>
        <Select required className="mt-2" value={informant ?? ""} onChange={(event) => setSelectedInformant(event.target.value as Informant)}>{informants.map((item) => <option key={item} value={item}>{label(item)}</option>)}</Select>
      </FormField>
      {action === "plan" ? <FormField label="Frequency" required>
        <Select required className="mt-2" value={cadence} onChange={(event) => setCadence(event.target.value as Cadence)}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="review">At review</option><option value="ad_hoc">Ad hoc</option></Select>
      </FormField> : <div className="space-y-2"><FormField label="Due date" required><Input name="dueDate" type="date" required min={localCalendarDate()} value={dueDate} onInput={(event) => setDueDate(event.currentTarget.value)} onChange={(event) => setDueDate(event.target.value)} /></FormField><p className="text-sm text-text-secondary">Choose the deadline for this request.</p></div>}
    </div>
    {!plan || plan.status === "completed" ? <p className="text-sm text-text-secondary">{plan ? "This monitoring plan is completed." : "No monitoring plan is recorded."} You can issue a one-off or review request. Set up a monitoring plan to add a recurring measure.</p> : null}
    {!informant ? <p className="text-sm text-text-secondary">This definition has no eligible person reporting.</p> : null}
    {error ? <p role="alert" className="rounded-xl bg-error-light p-3 text-sm text-error">{error}</p> : null}
    {actionsActive ? <ModalActions busy={busy}>
      <Button type="submit" form={formId} disabled={busy || !informant || (action === "plan" && !recurringAvailable)}>{busy ? "Saving..." : action === "plan" ? "Add to recurring plan" : action === "ad_hoc" ? "Issue once" : "Issue for review"}</Button>
    </ModalActions> : null}
  </fieldset></form>;
}

function label(value: string) { return value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " "); }
