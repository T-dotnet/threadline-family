import { z } from "zod";

export const evaluationMetricProtocolSchema = z.object({
  metricKey: z.string().regex(/^[a-z][a-z0-9_]{2,63}$/),
  protocolVersion: z.string().min(1).max(80),
  definition: z.string().min(1).max(500),
  eligiblePopulation: z.string().min(1).max(500),
  numeratorDefinition: z.string().min(1).max(500),
  denominatorDefinition: z.string().min(1).max(500),
  missingnessPolicy: z.literal("exclude_from_denominator_and_report"),
  efficacyClaim: z.literal(false),
});

export interface SyntheticEvaluationRecord {
  recordId: string;
  eligible: boolean;
  outcome: "met" | "not_met" | null;
  exclusionReason?: string;
}

export function calculateSyntheticEvaluationMetric(protocolInput: z.input<typeof evaluationMetricProtocolSchema>, records: SyntheticEvaluationRecord[]) {
  const protocol = evaluationMetricProtocolSchema.parse(protocolInput);
  const duplicate = records.find((record, index) => records.findIndex((candidate) => candidate.recordId === record.recordId) !== index);
  if (duplicate) throw new Error(`Duplicate evaluation record: ${duplicate.recordId}`);
  const eligible = records.filter((record) => record.eligible && !record.exclusionReason);
  const excluded = records.filter((record) => !record.eligible || Boolean(record.exclusionReason));
  const observed = eligible.filter((record) => record.outcome !== null);
  const missing = eligible.filter((record) => record.outcome === null);
  const numerator = observed.filter((record) => record.outcome === "met").length;
  return {
    metricKey: protocol.metricKey,
    protocolVersion: protocol.protocolVersion,
    definition: protocol.definition,
    eligiblePopulationCount: eligible.length,
    excludedCount: excluded.length,
    excludedByReason: Object.fromEntries([...new Set(excluded.map((record) => record.exclusionReason ?? "not_eligible"))].sort().map((reason) => [reason, excluded.filter((record) => (record.exclusionReason ?? "not_eligible") === reason).length])),
    denominator: observed.length,
    missingCount: missing.length,
    numerator,
    ratePercent: observed.length ? Math.round((numerator / observed.length) * 1000) / 10 : null,
    missingnessPolicy: protocol.missingnessPolicy,
    efficacyClaim: false as const,
  };
}
