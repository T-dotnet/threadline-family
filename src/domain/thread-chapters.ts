import { isOpenRequest } from "./collection";
import type { DemoState, GoalProgress, Patient, PersonalisedGoal } from "./model";
import { physicalMonitoringChecks } from "./monitoring";

export type CareState =
  | { kind: "connected"; clinicianName: string }
  | { kind: "independent" };

export interface PrimaryAction {
  label: string;
  kind: "review" | "shared" | "questionnaire" | "task" | "message" | "invitation" | "update";
  detail?: string;
  referenceId?: string;
}

export interface GoalProgressDisplay {
  primary: string;
  note: string;
  observedOn: string;
  author: string;
  readable: boolean;
}

export function authoritativeNextReviewDate(patient: Pick<Patient, "nextReviewDate">): string | null {
  return patient.nextReviewDate;
}

export function careState(state: DemoState, patientId: string): CareState {
  const relationship = state.relationships.find((item) =>
    item.patientId === patientId
    && item.status === "active"
    && (item.role === "lead_clinician" || item.role === "clinician"),
  );
  return relationship ? { kind: "connected", clinicianName: relationship.displayName } : { kind: "independent" };
}

export function clinicianPrimaryAction(state: DemoState, patientId: string): PrimaryAction | null {
  const review = state.reviewInstances.find((item) =>
    item.patientId === patientId && ["preparing", "in_progress", "draft_completed"].includes(item.status),
  );
  if (review) return { label: "Resume review", kind: "review", referenceId: review.id };
  const shared = state.receivedThreadItems.find((item) =>
    item.patientId === patientId && item.currentStatus !== "withdrawn" && item.clinicalStatus !== "clinician_confirmed",
  );
  if (shared) return { label: "Review shared items", kind: "shared", referenceId: shared.id };
  const chapterStart = latestChapterStart(state, patientId);
  const hasEvidence = state.measurementResults.some((item) => item.patientId === patientId && item.observedOn >= chapterStart);
  const hasReview = state.clinicalReviews.some((item) => item.patientId === patientId && item.reviewedOn >= chapterStart);
  return hasEvidence && !hasReview ? { label: "Start a review", kind: "review" } : null;
}

export function familyPrimaryActions(state: DemoState, patientId: string, userId: string): PrimaryAction[] {
  const requests = state.measurementRequests
    .filter((item) => item.patientId === patientId && item.respondent === "parent" && isOpenRequest(item))
    .sort((left, right) => (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31"));
  const inProgress = requests.find((item) => item.status === "in_progress");
  const due = requests.find((item) => ["issued", "pending", "overdue"].includes(item.status));
  const action = state.actions.find((item) => item.patientId === patientId && item.audience === "family" && item.status === "open");
  const unreadThread = state.careCommunicationThreads.find((thread) => {
    if (thread.patientId !== patientId) return false;
    const latest = state.careCommunicationEntries.filter((entry) => entry.threadId === thread.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const receipt = state.messageReadReceipts?.find((item) => item.threadId === thread.id && item.userId === userId);
    return Boolean(latest && latest.authorId !== userId && (!receipt || receipt.readThroughAt < latest.createdAt));
  });
  const unreadResource = state.resourceShares.find((item) => item.patientId === patientId && item.status === "shared" && !item.completedAt);
  const invitation = (state.patientInvitations ?? []).find((item) => item.patientId === patientId && item.status === "pending");
  const actions: PrimaryAction[] = [];
  if (inProgress) actions.push({ label: "Continue", kind: "questionnaire", detail: inProgress.displayName, referenceId: inProgress.id });
  if (due) actions.push({ label: "Start questionnaire", kind: "questionnaire", detail: due.displayName, referenceId: due.id });
  if (action) actions.push({ label: action.title, kind: "task", detail: action.detail, referenceId: action.id });
  if (unreadThread) actions.push({ label: "Read", kind: "message", detail: unreadThread.subject, referenceId: unreadThread.id });
  if (unreadResource) actions.push({ label: "Read", kind: "message", detail: "A resource has been shared", referenceId: unreadResource.id });
  if (invitation) actions.push({ label: "Review invitation", kind: "invitation", referenceId: invitation.id });
  actions.push({ label: "Add an update", kind: "update" });
  return actions;
}

export function duePhysicalChecks(state: DemoState, patientId: string, today?: string) {
  return physicalMonitoringChecks({
    medicationEvents: state.medicationEvents.filter((item) => item.patientId === patientId),
    measurements: state.physicalHealthMeasurements.filter((item) => item.patientId === patientId && (item.recordStatus ?? "active") === "active"),
    today,
  }).filter((item) => item.status === "due");
}

export function effectiveGoalStatus(state: DemoState, goal: PersonalisedGoal): PersonalisedGoal["status"] {
  const latest = (state.goalStatusEvents ?? [])
    .filter((item) => item.goalId === goal.id)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
  return latest?.toStatus ?? goal.status;
}

export function displayGoalProgress(
  goal: PersonalisedGoal,
  progress: GoalProgress,
  author = "Recorded contributor",
): GoalProgressDisplay {
  const value = progress.value;
  const unit = goal.unit.trim();
  const appendUnit = (number: number) => `${number}${unit ? ` ${unit}` : ""}`;
  if (value && typeof value === "object" && "count" in value && Number.isFinite(Number((value as { count: unknown }).count))) {
    return item(appendUnit(Number((value as { count: unknown }).count)), progress, author, true);
  }
  if (value && typeof value === "object" && (value as { kind?: unknown }).kind === "numeric" && Number.isFinite(Number((value as { value?: unknown }).value))) {
    return item(appendUnit(Number((value as { value: unknown }).value)), progress, author, true);
  }
  if (value && typeof value === "object" && typeof (value as { text?: unknown }).text === "string") {
    return item(String((value as { text: string }).text), progress, author, true);
  }
  if (typeof value === "string" || typeof value === "number") return item(String(value), progress, author, true);
  if (progress.note.trim()) return item(progress.note.trim(), progress, author, true);
  return item(`Update recorded on ${progress.observedOn}`, progress, author, false);
}

export function applicableInformationGaps(state: DemoState, patientId: string): string[] {
  const gaps: string[] = [];
  if (!state.medicationEvents.some((item) => item.patientId === patientId)) gaps.push("Treatment");
  if (!state.tolerabilityObservations.some((item) => item.patientId === patientId)) gaps.push("Side effects");
  if (!state.physicalHealthMeasurements.some((item) => item.patientId === patientId && (item.recordStatus ?? "active") === "active")) gaps.push("Physical health");
  if (!state.personalisedGoals.some((item) => item.patientId === patientId)) gaps.push("Goals");
  const activePlan = state.measurementPlans.some((item) => item.patientId === patientId && item.status === "active");
  if (!activePlan) gaps.push("Monitoring plan");
  return gaps;
}

function latestChapterStart(state: DemoState, patientId: string): string {
  return state.clinicalReviews.filter((item) => item.patientId === patientId).map((item) => item.reviewedOn).sort().at(-1)
    ?? state.patients.find((item) => item.id === patientId)?.createdAt.slice(0, 10)
    ?? "1970-01-01";
}

function item(primary: string, progress: GoalProgress, author: string, readable: boolean): GoalProgressDisplay {
  return { primary, note: progress.note.trim(), observedOn: progress.observedOn, author, readable };
}

