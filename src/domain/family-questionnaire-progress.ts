import type { DemoState, MeasurementRequest, MeasurementSession } from "./model";
import { familyVisibleRequests } from "./story";

/** Completion describes assigned family tasks, never a clinical or diagnostic outcome. */
export function familyQuestionnaireProgress(state: DemoState, patientId: string, contributorId: string | undefined) {
  const open = familyVisibleRequests(state.measurementRequests, patientId);
  const completed = state.measurementRequests.filter((item) => item.patientId === patientId && item.respondent === "parent" && item.status === "completed");
  const total = open.length + completed.length;
  return { open, completed: completed.length, total, percent: total ? Math.round((completed.length / total) * 100) : 0,
    request: (request: MeasurementRequest) => requestAnswerProgress(state, request, contributorId) };
}

export function requestAnswerProgress(state: DemoState, request: MeasurementRequest, contributorId: string | undefined) {
  const draft = contributorId ? state.measurementSessions.filter((item) => item.patientId === request.patientId && item.requestId === request.id && item.contributorId === contributorId && ["draft", "in_progress"].includes(item.status))
    .sort((left, right) => String(right.savedAt ?? "").localeCompare(String(left.savedAt ?? "")))[0] : undefined;
  const matches = state.instrumentDefinitions.filter((item) => item.key === request.instrumentKey && item.version === request.instrumentVersion);
  const record = request.instrumentDefinitionId ? matches.find((item) => item.id === request.instrumentDefinitionId) : matches.length === 1 ? matches[0] : undefined;
  const definition = record?.definition;
  const compatible = !draft || ((!draft.instrumentKey || draft.instrumentKey === request.instrumentKey) && (!draft.instrumentVersion || draft.instrumentVersion === request.instrumentVersion));
  const items = definition?.items ?? [];
  const itemKeys = new Set(items.map((item) => item.key));
  const answered = compatible ? new Set((draft?.responses ?? []).filter((response) => response.state === "answered" && itemKeys.has(response.itemKey)).map((response) => response.itemKey)).size : 0;
  return { draft: draft as MeasurementSession | undefined, answered, total: definition && items.length ? items.length : null,
    percent: definition && items.length ? Math.round((answered / items.length) * 100) : null };
}
