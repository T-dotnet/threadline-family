import { describe, expect, it } from "vitest";
import { instrumentDefinitionSchema, scoreResponses, type MeasurementResponse } from "../src/domain/instrument";
import { buildRcads25Definition, type Rcads25NormTable } from "../src/domain/rcads25";

function tables(): Rcads25NormTable[] {
  return (["3-4", "5-6", "7-8", "9-10", "11-12"] as const).flatMap((gradeBand) => (["boys", "girls"] as const).map((normGender) => ({
    gradeBand,
    normGender,
    depression: Array.from({ length: 31 }, (_, value) => value + 40),
    anxiety: Array.from({ length: 46 }, (_, value) => value + 40),
    total: Array.from({ length: 76 }, (_, value) => value + 40),
  })));
}

function definition() {
  return instrumentDefinitionSchema.parse(buildRcads25Definition({
    form: "youth",
    sourceCitation: "Authoritative synthetic test source",
    sourceSha256: "source",
    instructions: ["Synthetic test instructions"],
    prompts: Array.from({ length: 25 }, (_, index) => `Synthetic item ${index + 1}`),
    responseLabels: ["Synthetic option 0", "Synthetic option 1", "Synthetic option 2", "Synthetic option 3"],
    normReferenceId: "synthetic-norms",
    normVersion: "1",
    normSourceSha256: "norm-source",
    normTables: tables(),
  }));
}

function responses(value = 1): MeasurementResponse[] {
  return definition().items.map(({ key }) => ({ itemKey: key, state: "answered", rawValue: value }));
}

describe("RCADS-25 governed scoring", () => {
  it("keeps raw and standardised scores distinct with explicit norm provenance", () => {
    const result = scoreResponses(definition(), "definition-hash", responses(), { gradeBand: "7-8", normGender: "boys" });
    expect(result.values).toEqual({ depression_raw: 10, anxiety_raw: 15, total_raw: 25, depression_t: 50, anxiety_t: 55, total_t: 65 });
    expect(result.provenance).toMatchObject({ standardisationReferenceId: "synthetic-norms", gradeBand: "7-8", normGender: "boys", missingAsZero: false });
  });

  it("uses the UCLA prorating rule while preserving explicit missing responses", () => {
    const instrument = definition();
    const input = responses();
    const depressionKeys = instrument.scoring.rcads25?.depressionItemKeys ?? [];
    for (const key of depressionKeys.slice(0, 2)) {
      const response = input.find((item) => item.itemKey === key);
      if (response) { response.state = "nil"; response.rawValue = null; }
    }
    const result = scoreResponses(instrument, "definition-hash", input, { gradeBand: "3-4", normGender: "girls" });
    expect(result.values.depression_raw).toBe(10);
    expect(result.answeredCounts.depression_raw).toBe(8);
    expect(result.provenance.missingResponses).toEqual({ depression: 2, anxiety: 0, total: 2 });
  });

  it("refuses a scale with too many missing responses", () => {
    const instrument = definition();
    const input = responses();
    for (const key of (instrument.scoring.rcads25?.depressionItemKeys ?? []).slice(0, 3)) {
      const response = input.find((item) => item.itemKey === key);
      if (response) { response.state = "not_collected"; response.rawValue = null; }
    }
    expect(() => scoreResponses(instrument, "definition-hash", input, { gradeBand: "3-4", normGender: "boys" })).toThrow("too many missing");
  });

  it("refuses to standardise without a confirmed norm reference", () => {
    expect(() => scoreResponses(definition(), "definition-hash", responses())).toThrow("confirmed grade band");
  });
});
