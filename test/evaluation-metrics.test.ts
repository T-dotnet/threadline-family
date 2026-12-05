import { describe, expect, it } from "vitest";
import { calculateSyntheticEvaluationMetric } from "../src/domain/evaluation-metrics";

const protocol = {
  metricKey: "synthetic_review_completion",
  protocolVersion: "technical-evaluation-v1",
  definition: "Synthetic records with a completed governed review workflow.",
  eligiblePopulation: "Synthetic records with an initiated review in the evaluation window.",
  numeratorDefinition: "Eligible records with the technical outcome marked met.",
  denominatorDefinition: "Eligible records with an observed technical outcome; missing outcomes are reported and excluded.",
  missingnessPolicy: "exclude_from_denominator_and_report" as const,
  efficacyClaim: false as const,
};

describe("versioned synthetic evaluation metrics", () => {
  it("reports explicit eligibility, denominator, exclusions and missingness without an efficacy claim", () => {
    expect(calculateSyntheticEvaluationMetric(protocol, [
      { recordId: "a", eligible: true, outcome: "met" },
      { recordId: "b", eligible: true, outcome: "not_met" },
      { recordId: "c", eligible: true, outcome: null },
      { recordId: "d", eligible: false, outcome: null },
      { recordId: "e", eligible: true, outcome: "met", exclusionReason: "outside_protocol_window" },
    ])).toEqual({
      metricKey: "synthetic_review_completion", protocolVersion: "technical-evaluation-v1", definition: protocol.definition,
      eligiblePopulationCount: 3, excludedCount: 2, excludedByReason: { not_eligible: 1, outside_protocol_window: 1 },
      denominator: 2, missingCount: 1, numerator: 1, ratePercent: 50,
      missingnessPolicy: "exclude_from_denominator_and_report", efficacyClaim: false,
    });
  });

  it("rejects duplicate source records and reports an empty denominator without coercing missing data", () => {
    expect(() => calculateSyntheticEvaluationMetric(protocol, [{ recordId: "a", eligible: true, outcome: null }, { recordId: "a", eligible: true, outcome: "met" }])).toThrow("Duplicate");
    expect(calculateSyntheticEvaluationMetric(protocol, [{ recordId: "a", eligible: true, outcome: null }])).toMatchObject({ denominator: 0, missingCount: 1, numerator: 0, ratePercent: null });
  });
});
