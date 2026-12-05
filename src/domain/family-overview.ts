import type { DemoState } from "./model";
import { familyQuestionnaireProgress } from "./family-questionnaire-progress";
import { familySharedReports } from "./family-understanding";
import { familyVisibleActions } from "./story";
import { authoritativeNextReviewDate } from "./thread-chapters";

/** Call only for children returned by the current user's accessiblePatients. */
export function familyChildOverview(state: DemoState, patientId: string, contributorId: string | undefined) {
  const patient = state.patients.find((item) => item.id === patientId);
  const summary = familySharedReports(state, patientId).at(0);
  const summaryText = summary && [summary.content.familyNarrative, summary.content.whatWasDiscussed]
    .find((value): value is string => typeof value === "string" && Boolean(value.trim()));
  const preparation = familyQuestionnaireProgress(state, patientId, contributorId);
  const started = (request: typeof preparation.open[number]) => Boolean(preparation.request(request).draft?.responses.length);
  const open = preparation.open.sort((left, right) => Number(started(right)) - Number(started(left))
    || (left.dueDate ?? "9999").localeCompare(right.dueDate ?? "9999") || left.id.localeCompare(right.id));
  const nextRequest = open.at(0);
  const progress = nextRequest ? preparation.request(nextRequest) : null;
  return {
    summary,
    summaryText,
    questionnaires: {
      open, completed: preparation.completed, total: preparation.total, percent: preparation.percent, nextRequest,
      nextProgress: progress ? { answered: progress.answered, total: progress.total, percent: progress.percent, started: Boolean(progress.draft?.responses.length) } : null,
    },
    actions: familyVisibleActions(state.actions, patientId),
    nextReviewDate: patient ? authoritativeNextReviewDate(patient) : null,
  };
}
