import type { DemoState, PersonalisedGoal } from "./model";
import { displayGoalProgress, effectiveGoalStatus } from "./thread-chapters";

const order: Record<PersonalisedGoal["status"], number> = { active: 0, paused: 1, achieved: 2, closed: 3 };

export function familyPriorities(state: DemoState, patientId: string) {
  const statusEvents = (state.goalStatusEvents ?? []).filter((item) => item.patientId === patientId);
  const scopedState = { ...state, goalStatusEvents: statusEvents };
  const goals = state.personalisedGoals.filter((item) => item.patientId === patientId).map((goal) => {
    const status = effectiveGoalStatus(scopedState, goal);
    const updates = state.goalProgress.filter((item) => item.patientId === patientId && item.goalId === goal.id)
      .sort((left, right) => right.observedOn.localeCompare(left.observedOn));
    const latest = updates[0];
    const progress = latest ? displayGoalProgress(goal, latest, goalUpdateAuthor(latest.sourceKind)) : null;
    return { goal, status, updates, progress };
  }).sort((left, right) => order[left.status] - order[right.status]);
  const dates = [...goals.flatMap((item) => item.updates.map((update) => update.observedOn)),
    ...statusEvents.filter((event) => goals.some((item) => item.goal.id === event.goalId)).map((event) => event.createdAt)].sort();
  return { goals, current: goals.filter((item) => item.status === "active"), updatedAt: dates.at(-1) };
}

export function goalUpdateAuthor(sourceKind: string) {
  if (sourceKind === "family_entry") return "Family";
  if (sourceKind === "clinician_entry") return "Clinician";
  return "Recorded contributor";
}

export function goalTrackingLabel(goal: PersonalisedGoal) {
  if (["numeric", "count", "frequency", "duration"].includes(goal.measurementType)) return goal.unit ? `A number (${goal.unit})` : "With a number";
  if (goal.measurementType === "milestone") return "A milestone";
  return "In our own words";
}

export type FamilyPriority = ReturnType<typeof familyPriorities>["goals"][number];
