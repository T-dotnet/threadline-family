import { isOpenRequest } from "./collection";
import type { DemoState, MeasurementRequest } from "./model";

export type CheckInRespondent = "parent" | "child";

export interface CheckInTask {
  key: string;
  label: string;
  expectedSeconds: number;
  required: boolean;
  duePriority: number;
  administration: "instrument" | "observation" | "diary";
}

export interface CheckInBudget {
  respondent: CheckInRespondent;
  preferredSeconds: number;
  ceilingSeconds: number;
}

export interface CheckInPlan {
  selected: CheckInTask[];
  deferred: CheckInTask[];
  expectedSeconds: number;
  preferredSeconds: number;
  ceilingSeconds: number;
  exceedsPreferred: boolean;
  exceedsCeiling: boolean;
  clinicianExceptionRequired: boolean;
}

export const defaultCheckInBudgets: Record<CheckInRespondent, CheckInBudget> = {
  parent: { respondent: "parent", preferredSeconds: 5 * 60, ceilingSeconds: 10 * 60 },
  child: { respondent: "child", preferredSeconds: 3 * 60, ceilingSeconds: 5 * 60 },
};

export function planCheckIn(tasks: CheckInTask[], budget: CheckInBudget): CheckInPlan {
  const ordered = [...tasks].sort((left, right) => Number(right.required) - Number(left.required) || left.duePriority - right.duePriority || left.key.localeCompare(right.key));
  const selected: CheckInTask[] = [];
  const deferred: CheckInTask[] = [];
  let expectedSeconds = 0;

  for (const task of ordered) {
    validateTask(task);
    if (task.required || expectedSeconds + task.expectedSeconds <= budget.ceilingSeconds) {
      selected.push(task);
      expectedSeconds += task.expectedSeconds;
    } else {
      deferred.push(task);
    }
  }

  return {
    selected,
    deferred,
    expectedSeconds,
    preferredSeconds: budget.preferredSeconds,
    ceilingSeconds: budget.ceilingSeconds,
    exceedsPreferred: expectedSeconds > budget.preferredSeconds,
    exceedsCeiling: expectedSeconds > budget.ceilingSeconds,
    clinicianExceptionRequired: expectedSeconds > budget.ceilingSeconds,
  };
}

export function formatExpectedTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error("Expected completion time must be a non-negative number.");
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes === 1 ? "About 1 minute" : `About ${minutes} minutes`;
}

/** The same recorded workload powers the questionnaire summary and its breakdown. */
export function outstandingCheckInWorkload(state: Pick<DemoState, "measurementRequests" | "sleepLayerActivations">, patientId: string, respondent?: MeasurementRequest["respondent"]) {
  const openRequests = state.measurementRequests.filter((item) => item.patientId === patientId && (!respondent || item.respondent === respondent) && item.status !== "draft" && isOpenRequest(item));
  const activeDiary = state.sleepLayerActivations.some((item) => item.patientId === patientId && item.layerKey === "seven_night_diary" && item.status === "active");
  return { openRequests, activeDiary, expectedSeconds: openRequests.length * 180 + (activeDiary ? 60 : 0) };
}

function validateTask(task: CheckInTask) {
  if (!task.key.trim() || !task.label.trim()) throw new Error("Check-in tasks require an identity and label.");
  if (!Number.isFinite(task.expectedSeconds) || task.expectedSeconds <= 0) throw new Error("Check-in task duration must be positive.");
}
