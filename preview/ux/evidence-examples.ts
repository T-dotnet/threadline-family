import type { DemoState, MeasurementSession } from "../../src/domain/model";
import { scoreResponses } from "../../src/domain/instrument";
import { interimSwanDefinition } from "../../src/data/instruments/swan";

/** Local layout fixtures only. The existing instrument content and scoring are used unchanged. */
export function seedEvidenceExamples(state: DemoState, patientId: string): void {
  const definition = interimSwanDefinition;
  const contentHash = "de0b805c121089661c98ecf5148a04cfff89d1364fd748dbf8920d873aea93e0";
  const definitionId = "ux-evidence-existing-swan";
  if (state.instrumentDefinitions.some((item) => item.id === definitionId)) return;
  state.instrumentDefinitions.push({ id: definitionId, key: definition.key, version: definition.version, displayName: definition.displayName,
    contentHash, familyKey: "swan", technicalStatus: "validated", availability: "synthetic_only", isActive: true, releaseDate: null,
    sourceReferences: [{ label: "Existing private synthetic demonstrator definition", url: "https://www.phenxtoolkit.org/protocols/view/121502" }], definition: structuredClone(definition) });
  const samples = [
    { id: "parent-a-earlier", date: "2026-11-05", informant: "parent" as const, rater: "parent-a", label: "Caregiver A", values: [1, 0] },
    { id: "parent-a-latest", date: "2026-12-01", informant: "parent" as const, rater: "parent-a", label: "Caregiver A", values: [0, 1] },
    { id: "parent-b", date: "2026-11-30", informant: "parent" as const, rater: "parent-b", label: "Caregiver B", values: [1, 1] },
    { id: "teacher", date: "2026-11-29", informant: "teacher" as const, rater: "teacher", label: "Teacher", values: [0, -1] },
  ];
  for (const sample of samples) {
    const sessionId = `ux-evidence-${sample.id}`;
    const at = `${sample.date}T09:00:00Z`;
    const responses: MeasurementSession["responses"] = definition.items.map((item, index) => ({ itemKey: item.key, state: "answered", rawValue: sample.values[index < 9 ? 0 : 1], savedAt: at }));
    const scored = scoreResponses(definition, contentHash, responses);
    state.measurementSessions.push({ id: sessionId, patientId, requestId: null, instrumentKey: definition.key, instrumentVersion: definition.version,
      definitionHash: contentHash, informant: sample.informant, status: "submitted", context: { purpose: "Synthetic interface example only. No clinical claim.", source: "local_ui_fixture", observedOn: sample.date },
      startedAt: at, savedAt: at, submittedAt: at, contributorId: `ux-evidence-${sample.rater}`, invitationId: null, contributorLabel: sample.label, assistance: {}, responses });
    state.measurementResults.push({ id: `ux-evidence-result-${sample.id}`, patientId, sessionId, instrumentKey: definition.key, instrumentVersion: definition.version,
      informant: sample.informant, observedOn: sample.date, scoringKey: definition.scoring.key, scoringVersion: definition.scoring.version, values: scored.values,
      answeredCounts: scored.answeredCounts, calculationProvenance: { ...scored.provenance, syntheticInterfaceExample: true }, sourceKind: "collected", raterKey: `ux-evidence-${sample.rater}`, raterLabel: sample.label });
  }
  const plan = state.measurementPlans.find((item) => item.patientId === patientId);
  const version = plan ? state.measurementPlanVersions.find((item) => item.planId === plan.id && item.version === plan.currentVersion) : undefined;
  state.measurementRequests.push(...([
    { id: "scheduled-parent", requestKind: "plan", respondent: "parent", status: "issued", date: "2026-12-10" },
    { id: "scheduled-teacher", requestKind: "plan", respondent: "teacher", status: "pending", date: "2026-12-11" },
    { id: "one-off-parent", requestKind: "ad_hoc", respondent: "parent", status: "issued", date: "2026-12-06" },
    { id: "review-teacher", requestKind: "review", respondent: "teacher", status: "completed", date: "2026-11-29" },
  ] as const).map((item) => ({ id: `ux-evidence-request-${item.id}`, patientId, instrumentKey: definition.key, instrumentVersion: definition.version,
    instrumentDefinitionId: definitionId, displayName: definition.displayName, requestKind: item.requestKind, respondent: item.respondent,
    status: item.status, planVersionId: item.requestKind === "plan" ? version?.id ?? null : null, dueDate: item.date, dueLabel: `Due ${item.date}`, issuedAt: "2026-12-02T00:00:00Z", completedAt: item.status === "completed" ? `${item.date}T09:00:00Z` : null })));
}
