import type { DemoState, MeasurementRequest, PatientAction } from "./model";
import { measurementSeries } from "./longitudinal";
import { receivedItemDate, receivedItemLabel } from "./thread-experience";

export type StoryAudience = "clinician" | "family";

export interface StoryMeasurementComparison {
  key: string;
  instrumentName: string;
  domain: string;
  informant: DemoState["measurementResults"][number]["informant"];
  rater: string;
  latest: { value: number; date: string; resultId: string };
  previous: { value: number; date: string; resultId: string } | null;
}

export interface StoryDevelopment {
  id: string;
  date: string;
  kind: "care" | "measurement" | "observation" | "strength" | "goal" | "life" | "shared" | "review";
  title: string;
  detail: string;
  source: string;
  clinicianOnly?: boolean;
}

export interface StoryChapter {
  key: string;
  label: string;
  year: string;
  items: StoryDevelopment[];
}

export function storyMeasurementComparisons(state: DemoState, patientId: string): StoryMeasurementComparison[] {
  return measurementSeries(state.measurementResults.filter((result) => result.patientId === patientId))
    .flatMap((series): StoryMeasurementComparison[] => {
      const latest = series.points.at(-1);
      if (!latest) return [];
      const previous = series.points.at(-2) ?? null;
      const definition = state.instrumentDefinitions.find((item) => item.key === latest.result.instrumentKey && item.version === latest.result.instrumentVersion);
      const domainKey = series.key.split("|")[4] ?? "result";
      const domain = definition?.definition.domains.find((item) => item.key === domainKey)?.label ?? sentenceLabel(domainKey);
      return [{
        key: series.key,
        instrumentName: definition?.displayName ?? latest.result.instrumentKey.toUpperCase(),
        domain,
        informant: latest.result.informant,
        rater: latest.result.raterLabel ?? latest.result.informant,
        latest: { value: latest.value, date: latest.date, resultId: latest.id },
        previous: previous ? { value: previous.value, date: previous.date, resultId: previous.id } : null,
      } satisfies StoryMeasurementComparison];
    })
    .sort((left, right) => right.latest.date.localeCompare(left.latest.date) || left.instrumentName.localeCompare(right.instrumentName));
}

export function currentTreatmentSummary(state: DemoState, patientId: string): string {
  const latest = new Map<string, DemoState["medicationEvents"][number]>();
  for (const item of state.medicationEvents.filter((event) => event.patientId === patientId).sort((left, right) => left.occurredOn.localeCompare(right.occurredOn))) {
    latest.set(item.medicationName.trim().toLowerCase(), item);
  }
  const active = [...latest.values()].filter((item) => item.eventType !== "stopped");
  if (!active.length) return "No current medication recorded";
  return active.map((item) => [item.medicationName, item.doseValue === null ? "" : `${item.doseValue} ${medicationUnit(item.doseUnit)}`, item.schedule].filter(Boolean).join(" ")).join("; ");
}

export function familyVisibleActions(actions: PatientAction[], patientId: string): PatientAction[] {
  return actions.filter((action) => action.patientId === patientId && action.audience === "family" && action.status === "open");
}

export function familyVisibleRequests(requests: MeasurementRequest[], patientId: string): MeasurementRequest[] {
  return requests.filter((request) => request.patientId === patientId && request.respondent === "parent" && ["issued", "requested", "pending", "in_progress", "overdue"].includes(request.status));
}

export function storyDevelopments(state: DemoState, patientId: string, audience: StoryAudience): StoryDevelopment[] {
  const items: StoryDevelopment[] = [
    ...state.measurementResults.filter((item) => item.patientId === patientId).map((item) => ({ id: `measurement-${item.id}`, date: item.observedOn, kind: "measurement" as const, title: `${item.instrumentKey.toUpperCase()} ${sentenceLabel(Object.keys(item.values)[0] ?? "result")}`, detail: `${item.raterLabel ?? sentenceLabel(item.informant)} contribution recorded`, source: item.sourceKind })),
    ...state.medicationEvents.filter((item) => item.patientId === patientId).map((item) => ({ id: `med-${item.id}`, date: item.occurredOn, kind: "care" as const, title: medicationTitle(item), detail: [item.reason, item.adherence ? `Adherence reported: ${item.adherence}` : ""].filter(Boolean).join(". "), source: item.sourceKind })),
    ...state.interventionEvents.filter((item) => item.patientId === patientId).map((item) => ({ id: `intervention-${item.id}`, date: item.occurredOn, kind: "care" as const, title: item.title, detail: item.detail, source: item.sourceKind })),
    ...state.everydayObservations.filter((item) => item.patientId === patientId).map((item) => ({ id: `observation-${item.id}`, date: item.observationDate, kind: "observation" as const, title: "Everyday observation", detail: item.observation, source: `${item.informant} report` })),
    ...state.strengthReflections.filter((item) => item.patientId === patientId).map((item) => ({ id: `strength-${item.id}`, date: item.observedOn, kind: "strength" as const, title: item.category.replaceAll("_", " "), detail: item.reflection, source: `${item.informant} report` })),
    ...state.goalProgress.filter((item) => item.patientId === patientId).map((item) => ({ id: `goal-${item.id}`, date: item.observedOn, kind: "goal" as const, title: state.personalisedGoals.find((goal) => goal.id === item.goalId)?.title ?? "Goal update", detail: item.note || readableValue(item.value), source: item.sourceKind })),
    ...state.careActivityRecords.filter((item) => item.patientId === patientId).map((item) => ({ id: `life-${item.id}`, date: item.occurredOn, kind: "life" as const, title: item.title, detail: item.detail || item.status.replaceAll("_", " "), source: `${item.reportedBy} report` })),
    ...state.receivedThreadItems.filter((item) => item.patientId === patientId).map((item) => ({ id: `shared-${item.id}`, date: receivedItemDate(item), kind: "shared" as const, title: receivedItemLabel(item), detail: item.currentStatus === "withdrawn" ? "Withdrawn by the source and retained as history" : item.clinicalStatus === "clinician_confirmed" ? "Clinician confirmed" : "Family-provided history", source: item.originSystem === "snap5" ? "SNAP-5" : "Navigator" })),
  ];

  if (audience === "clinician") {
    items.push(
      ...state.clinicalReviews.filter((item) => item.patientId === patientId).map((item) => ({ id: `review-${item.id}`, date: item.reviewedOn, kind: "review" as const, title: "Clinical review", detail: item.summary || "Review recorded", source: item.sourceKind })),
      ...state.physicalHealthMeasurements.filter((item) => item.patientId === patientId && (item.recordStatus ?? "active") === "active").map((item) => ({ id: `physical-${item.id}`, date: item.observedOn, kind: "care" as const, title: "Physical health recorded", detail: physicalSummary(item), source: item.sourceKind })),
      ...state.tolerabilityObservations.filter((item) => item.patientId === patientId).map((item) => ({ id: `tolerability-${item.id}`, date: item.observedOn, kind: "care" as const, title: item.symptom, detail: `${item.severity.replaceAll("_", " ")} reported by ${item.informant}`, source: item.sourceKind })),
      ...state.childStructuredContributions.filter((item) => item.patientId === patientId).map((item) => ({ id: `child-${item.id}`, date: item.observedOn, kind: "observation" as const, title: "Child's own view", detail: readableValue(item.responseValue), source: "Facilitated contribution", clinicianOnly: state.childParticipationProfiles.find((profile) => profile.id === item.profileId)?.confidentialityScope === "clinician_only" })),
    );
  }

  return items.filter((item) => Boolean(item.date)).sort((left, right) => right.date.localeCompare(left.date) || left.id.localeCompare(right.id));
}

export function currentChapterStart(state: DemoState, patientId: string): string {
  const latestReview = state.clinicalReviews.filter((item) => item.patientId === patientId).map((item) => item.reviewedOn).sort().at(-1);
  return latestReview ?? state.patients.find((item) => item.id === patientId)?.createdAt.slice(0, 10) ?? "1970-01-01";
}

export function earlierStoryChapters(state: DemoState, patientId: string, audience: StoryAudience): StoryChapter[] {
  const since = currentChapterStart(state, patientId);
  const grouped = new Map<string, StoryDevelopment[]>();
  for (const item of storyDevelopments(state, patientId, audience).filter((entry) => entry.date < since)) {
    const key = item.date.slice(0, 7);
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }
  return [...grouped.entries()].sort(([left], [right]) => right.localeCompare(left)).map(([key, items]) => ({
    key,
    label: monthLabel(key),
    year: key.slice(0, 4),
    items,
  }));
}

function medicationTitle(item: DemoState["medicationEvents"][number]): string {
  const event = item.eventType === "dose_changed" ? "dose changed" : item.eventType.replaceAll("_", " ");
  const dose = item.doseValue === null ? "" : ` to ${item.doseValue} ${medicationUnit(item.doseUnit)}`;
  return `${item.medicationName} ${event}${dose}`.trim();
}

function physicalSummary(item: DemoState["physicalHealthMeasurements"][number]): string {
  return [
    item.heightCm === null ? "" : `${item.heightCm} cm`,
    item.weightKg === null ? "" : `${item.weightKg} kg`,
    item.systolicBp === null || item.diastolicBp === null ? "" : `${item.systolicBp}/${item.diastolicBp} mmHg`,
    item.heartRate === null ? "" : `${item.heartRate} bpm`,
  ].filter(Boolean).join(", ") || "Recorded values retained";
}

function readableValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (value && typeof value === "object" && "text" in value) return String((value as { text: unknown }).text);
  return "Progress recorded";
}

function monthLabel(key: string): string {
  const parsed = new Date(`${key}-01T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? key : parsed.toLocaleDateString("en-AU", { month: "long", year: "numeric" });
}

export function sentenceLabel(value: string): string {
  const text = value.replaceAll("_", " ").replaceAll("-", " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "Result";
}

export function medicationUnit(value: string): string {
  const unit = value.trim().toLowerCase();
  return unit === "mg" || unit === "mcg" || unit === "g" || unit === "ml" ? unit : value.trim();
}
