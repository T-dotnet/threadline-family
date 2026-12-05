import type { DemoState } from "./model";

/** Saved configuration only. Clinical records and optional monitoring do not gate setup. */
export function pendingCareSetupItems(state: DemoState, patientId: string): string[] {
  const patient = state.patients.find((item) => item.id === patientId);
  if (!patient) return [];

  const pending: string[] = [];
  const plan = state.measurementPlans.find((item) => item.patientId === patientId);
  const version = plan && state.measurementPlanVersions.find((item) => item.planId === plan.id && item.version === plan.currentVersion);
  if (!version?.stageKey?.trim()) pending.push("Monitoring plan");

  // Paused or withdrawn participation is a recorded decision, as is a paused plan.
  if (patient.age < 18 && !state.childParticipationProfiles.some((item) => item.patientId === patientId)) {
    pending.push("Child participation");
  }
  return pending;
}
