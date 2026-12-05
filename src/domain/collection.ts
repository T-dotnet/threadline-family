import type { MeasurementRequest } from "./model";

const openStatuses = new Set<MeasurementRequest["status"]>(["draft", "issued", "pending", "in_progress", "overdue"]);

export function isOpenRequest(request: MeasurementRequest): boolean {
  return openStatuses.has(request.status);
}

export function requestStatusLabel(status: MeasurementRequest["status"]): string {
  if (status === "in_progress") return "In progress";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function collectionReadiness(requests: MeasurementRequest[]) {
  const open = requests.filter(isOpenRequest);
  const completed = requests.filter(({ status }) => status === "completed");
  const overdue = open.filter(({ status }) => status === "overdue");
  const latestCompletedInformants = new Set(completed.map(({ respondent }) => respondent));
  const eligible = requests.filter(({ status }) => status !== "draft" && status !== "cancelled" && status !== "expired");
  const requestedInformants = new Set(eligible.map(({ respondent }) => respondent));
  const missingInformants = [...requestedInformants].filter((informant) => !latestCompletedInformants.has(informant));
  const responseRate = eligible.length ? Math.round((completed.length / eligible.length) * 100) : null;
  return { received: completed.length, outstanding: open.length, overdue: overdue.length, responseRate, responseRateDenominator: eligible.length, missingInformants };
}
