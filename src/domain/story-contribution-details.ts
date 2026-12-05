import type { DemoState } from "./model";
import { displayDate } from "./longitudinal";
import { sentenceLabel, type StoryDevelopment } from "./story";
import { displayGoalProgress } from "./thread-chapters";

export interface StoryContributionDetails {
  fields: { label: string; value: string }[];
  status?: string;
}

/** Additional recorded facts only. Never infer an author or interpret a result. */
export function storyContributionDetails(state: DemoState, development: StoryDevelopment): StoryContributionDetails {
  const result: StoryContributionDetails = { fields: [{ label: "Source", value: sentenceLabel(development.source || "Recorded in Threadline") }] };
  const add = (label: string, value: string | number | null | undefined) => {
    if (value !== null && value !== undefined && String(value).trim()) result.fields.push({ label, value: String(value) });
  };
  const source = (record: { sourceKind?: string; sourceRecordKey?: string }) => {
    if (record.sourceKind) add("Recorded in", sentenceLabel(record.sourceKind));
    add("Record reference", record.sourceRecordKey);
  };
  const find = <T extends { id: string }>(prefix: string, records: T[]): T | undefined => records.find((record) => development.id === `${prefix}-${record.id}`);
  const observation = find("observation", state.everydayObservations);
  if (observation) {
    if (observation.category) add("Context", sentenceLabel(observation.category));
    add("Reported by", sentenceLabel(observation.informant));
    add("Version", observation.version);
    if (observation.submittedAt) add("Date added", displayDate(observation.submittedAt));
    if (observation.supersedesId) {
      result.status = "Corrected observation";
      add("Replaces observation", observation.supersedesId);
      add("Correction reason", observation.correctionReason);
    }
    const newer = state.everydayObservations.find((record) => record.patientId === observation.patientId && record.supersedesId === observation.id);
    if (newer) { result.status = "Earlier version"; add("Replaced by observation", newer.sourceRecordKey || newer.id); }
    source(observation);
    return result;
  }
  const strength = find("strength", state.strengthReflections);
  if (strength) { add("Context", sentenceLabel(strength.category)); add("Reported by", sentenceLabel(strength.informant)); source(strength); return result; }
  const goal = find("goal", state.goalProgress);
  if (goal) {
    const definition = state.personalisedGoals.find((item) => item.id === goal.goalId);
    if (definition) add("Recorded progress", displayGoalProgress(definition, goal).primary);
    source(goal); return result;
  }
  const activity = find("life", state.careActivityRecords);
  if (activity) {
    add("Activity", sentenceLabel(activity.activityType)); add("Status", sentenceLabel(activity.status));
    add("Reported by", sentenceLabel(activity.reportedBy));
    if (activity.endedOn) add("Ended", displayDate(activity.endedOn));
    source(activity); return result;
  }
  const intervention = find("intervention", state.interventionEvents);
  if (intervention) {
    add("Type", sentenceLabel(intervention.interventionType));
    if (intervention.endedOn) add("Ended", displayDate(intervention.endedOn));
    source(intervention); return result;
  }
  const medication = find("med", state.medicationEvents);
  if (medication) {
    add("Formulation", medication.formulation); add("Schedule", medication.schedule);
    source(medication); return result;
  }
  const measurement = find("measurement", state.measurementResults);
  if (measurement) {
    add("Instrument version", measurement.instrumentVersion);
    add("Result reference", measurement.id);
    add("Reported by", measurement.raterLabel || sentenceLabel(measurement.informant));
    const definition = state.instrumentDefinitions.find((item) => item.key === measurement.instrumentKey && item.version === measurement.instrumentVersion);
    for (const [key, value] of Object.entries(measurement.values)) add(definition?.definition.domains.find((domain) => domain.key === key)?.label ?? sentenceLabel(key), value);
    source(measurement); return result;
  }
  const review = find("review", state.clinicalReviews);
  if (review) { source(review); return result; }
  const physical = find("physical", state.physicalHealthMeasurements);
  if (physical) { add("Context", physical.context); source(physical); return result; }
  const tolerability = find("tolerability", state.tolerabilityObservations);
  if (tolerability) { add("Treatment context", tolerability.treatmentContext); add("Notes", tolerability.notes); if (tolerability.impact) add("Impact", sentenceLabel(tolerability.impact)); source(tolerability); return result; }
  const child = find("child", state.childStructuredContributions);
  if (child) { add("Category", sentenceLabel(child.category)); add("Age when recorded", child.ageAtContribution); return result; }
  const shared = find("shared", state.receivedThreadItems);
  if (shared) {
    add("Source status", sentenceLabel(shared.currentStatus)); add("Review status", sentenceLabel(shared.clinicalStatus));
    add("Source version", shared.originVersion); add("Record reference", shared.originRecordId);
  }
  return result;
}
