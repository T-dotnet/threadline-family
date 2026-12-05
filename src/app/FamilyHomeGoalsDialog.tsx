import { useState, type RefObject } from "react";
import { familyPriorities, goalTrackingLabel } from "../domain/family-priorities";
import { Button } from "../ui/button";
import { Modal, ModalActions } from "../ui/modal";
import { RecordRow } from "../ui/record-row";
import { GoalCreate, GoalUpdate } from "./GoalExperience";
import { useDemo } from "./use-demo";

/** Home edits the selected child's existing goals without changing its route. */
export function FamilyHomeGoalsDialog({ patientId, intent, initialGoalId, onClose, onSaved, returnFocusRef }: {
  patientId: string;
  intent: "create" | "update";
  initialGoalId?: string;
  onClose(): void;
  onSaved(message: string): void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}) {
  const { state, user } = useDemo();
  const [selectedId, setSelectedId] = useState(initialGoalId ?? null);
  const [busy, setBusy] = useState(false);
  const patient = state.patients.find(item => item.id === patientId);
  const goals = familyPriorities(state, patientId).current.map(item => item.goal);
  const selectedGoal = selectedId ? goals.find(item => item.id === selectedId) : null;
  if (!user || !patient) return null;
  const create = intent === "create";
  const picking = !create && !selectedId;
  return <Modal key={create ? "create" : selectedId ?? "choose"}
    title={create ? "Set a goal" : picking ? "Update goals" : selectedGoal ? `Update ${selectedGoal.title}` : "Goal unavailable"}
    description={create ? "Start with something that would make a difference to your family." : picking ? `Choose a goal for ${patient.givenName}.` : undefined}
    busy={busy} onClose={onClose} returnFocusRef={returnFocusRef}
    backAction={!create && selectedId && !initialGoalId ? { label: "All goals", onBack: () => setSelectedId(null) } : undefined}>
    {create ? <GoalCreate patientId={patientId} embedded onBusyChange={setBusy} onDone={() => onSaved("Your goal has been added.")} />
      : selectedGoal ? <GoalUpdate key={selectedGoal.id} goal={selectedGoal} embedded onBusyChange={setBusy} onDone={() => onSaved("Your goal update has been saved.")} />
        : picking ? <><div className="family-home-goal-picker">{goals.length ? goals.map(goal => <RecordRow key={goal.id} title={goal.title} metadata={goal.ownerType === "family_defined" ? "Family defined" : "Clinician agreed"} description={goalTrackingLabel(goal)} actions={<Button variant="secondary" onClick={() => setSelectedId(goal.id)}>Update goal</Button>} />) : <p>There are no current goals to update. Close this window to return Home.</p>}</div><ModalActions busy={busy} /></>
          : <><p>This goal is no longer active for {patient.givenName}. Close this window to return to your current goals.</p><ModalActions busy={busy} /></>}
  </Modal>;
}
