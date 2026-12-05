import type { DemoState } from "./model";

/** Only deliberately shared, current family reports may enter the family picture. */
export function familySharedReports(state: DemoState, patientId: string) {
  const reports = state.reviewReports.filter((item) => item.patientId === patientId && item.audience === "family" && item.status === "approved" && item.sharingStatus === "shared" && !item.revokedAt);
  return reports.filter((item) => !reports.some((newer) => newer.supersedesId === item.id))
    .sort((a, b) => String(b.sharedAt ?? b.createdAt).localeCompare(String(a.sharedAt ?? a.createdAt)));
}

export function familyUnderstanding(state: DemoState, patientId: string) {
  const report = familySharedReports(state, patientId)[0];
  const strengths = state.strengthReflections.filter((item) => item.patientId === patientId && item.informant === "parent")
    .sort((a, b) => b.observedOn.localeCompare(a.observedOn));
  const observations = state.everydayObservations.filter((item) => item.patientId === patientId && item.informant === "parent");
  const currentObservations = observations.filter((item) => !observations.some((newer) => newer.supersedesId === item.id))
    .sort((a, b) => b.observationDate.localeCompare(a.observationDate));
  const narrative = report && [report.content.familyNarrative, report.content.whatWasDiscussed]
    .find((value): value is string => typeof value === "string" && Boolean(value.trim()));
  const dates = [report?.sharedAt, ...strengths.map((item) => item.observedOn), ...currentObservations.map((item) => item.observationDate)].filter((value): value is string => Boolean(value)).sort();
  return { report, narrative, strengths, observations: currentObservations, updatedAt: dates.at(-1) };
}
