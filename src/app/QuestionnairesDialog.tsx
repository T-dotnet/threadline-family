import { useState, type RefObject } from "react";
import { formatExpectedTime, outstandingCheckInWorkload } from "../domain/check-in-burden";
import { Modal } from "../ui/modal";
import { MeasurementPanel } from "./MeasurementPanel";
import { CheckInEffortDetails } from "./CheckInEffortDetails";
import { useDemo } from "./use-demo";

export function QuestionnairesDialog({ patientId, onClose, onNavigateAway, returnFocusRef }: { patientId: string; onClose(): void; onNavigateAway(): void; returnFocusRef: RefObject<HTMLElement | null> }) {
  const { state } = useDemo();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const workload = outstandingCheckInWorkload(state, patientId);
  const outstanding = workload.openRequests.length;
  const hasEstimate = workload.expectedSeconds > 0;
  const context = state.patients.find((item) => item.id === patientId)?.givenName;

  return <Modal title="Questionnaires" context={context} busy={busy} dirty={editing ? undefined : false} resetKey={editing ? "questionnaire" : "requests"} returnFocusRef={returnFocusRef} onClose={onClose} onNavigateAway={onNavigateAway}>
      <section aria-label="Questionnaire summary" className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-normal leading-6">
        <p className="min-w-0 text-sm leading-6 text-text-secondary">{outstanding ? `${outstanding} outstanding` : "No outstanding questionnaires"}{hasEstimate ? <> · {formatExpectedTime(workload.expectedSeconds)} total{workload.activeDiary ? ", including sleep diary" : ""}</> : null}</p>
      </section>
      <CheckInEffortDetails patientId={patientId} />
      <MeasurementPanel patientId={patientId} showPlan={false} sections="requests" onBusyChange={setBusy} onEditingChange={setEditing} />
  </Modal>;
}
