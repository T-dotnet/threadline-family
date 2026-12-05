import { describe, expect, it } from "vitest";
import { interimSwanDefinition } from "../src/data/instruments/swan";
import { definitionHash, instrumentDefinitionSchema, scoreResponses, validateForSubmission, validateResponse } from "../src/domain/instrument";

describe("universal measurement engine", () => {
  it("validates the versioned interim SWAN definition", () => {
    const definition = instrumentDefinitionSchema.parse(interimSwanDefinition);
    expect(definition.items).toHaveLength(18);
    expect(definition.items.filter(({ domainKey }) => domainKey === "inattention")).toHaveLength(9);
    expect(definition.items.filter(({ domainKey }) => domainKey === "hyperactivity_impulsivity")).toHaveLength(9);
    expect(definition.eligibleInformants).toEqual(["parent", "teacher"]);
  });

  it("treats missing states as distinct from zero", () => {
    const responses = interimSwanDefinition.items.map(({ key }, index) => ({
      itemKey: key,
      state: index === 0 ? "not_collected" as const : "answered" as const,
      rawValue: index === 0 ? null : 0,
    }));
    expect(validateForSubmission(interimSwanDefinition, responses)).toContain("swan_01: this approved definition requires an answer for scoring.");
    expect(() => scoreResponses(interimSwanDefinition, "a".repeat(64), responses)).toThrow(/requires an answer/);
  });

  it("calculates separate domain means with explicit provenance", () => {
    const responses = interimSwanDefinition.items.map(({ key }, index) => ({ itemKey: key, state: "answered" as const, rawValue: index < 9 ? 1 : -1 }));
    const result = scoreResponses(interimSwanDefinition, "a".repeat(64), responses);
    expect(result.values).toEqual({ inattention: 1, hyperactivity_impulsivity: -1 });
    expect(result.answeredCounts).toEqual({ inattention: 9, hyperactivity_impulsivity: 9 });
    expect(result.provenance).toMatchObject({ method: "domain_mean", definitionVersion: "phenx-px121502", definitionHash: "a".repeat(64) });
  });

  it("pins the definition content hash used by persistence", async () => {
    expect(await definitionHash(interimSwanDefinition)).toBe("de0b805c121089661c98ecf5148a04cfff89d1364fd748dbf8920d873aea93e0");
  });

  it("calculates configured aggregates while excluding explicit not-applicable answers", () => {
    const definition = instrumentDefinitionSchema.parse({
      schemaVersion: "1.0", key: "functional-fixture", version: "1", status: "test", displayName: "Functional fixture",
      description: "Synthetic configured aggregate fixture.", sourceCitation: "Synthetic test fixture.", rightsStatus: "approved",
      eligibleInformants: ["parent"], instructions: [], domains: [{ key: "function", label: "Function" }],
      items: ["a", "b", "c"].map((key) => ({ key, domainKey: "function", prompt: key, responseType: "single_choice" as const, required: true, options: [{ key: "0", label: "Zero", value: 0 }, { key: "2", label: "Two", value: 2 }, { key: "na", label: "Not applicable", value: "na" }] })),
      scoring: { key: "configured", version: "1", method: "configured_aggregates", decimals: 2, outputs: [
        { key: "mean", label: "Mean", operation: "mean", itemKeys: ["a", "b", "c"], minimumAnswered: 0 },
        { key: "total", label: "Total", operation: "sum", itemKeys: ["a", "b", "c"], minimumAnswered: 0 },
        { key: "count_2_or_3", label: "Count", operation: "count_gte", threshold: 2, itemKeys: ["a", "b", "c"], minimumAnswered: 0 },
      ] },
    });
    const result = scoreResponses(definition, "b".repeat(64), [
      { itemKey: "a", state: "answered", rawValue: 2 }, { itemKey: "b", state: "answered", rawValue: 0 }, { itemKey: "c", state: "answered", rawValue: "na" },
    ]);
    expect(result.values).toEqual({ mean: 1, total: 2, count_2_or_3: 1 });
    expect(result.answeredCounts).toEqual({ mean: 2, total: 2, count_2_or_3: 2 });
  });

  it("supports governed response types without treating missing values as answers", () => {
    const definition = instrumentDefinitionSchema.parse({
      ...interimSwanDefinition,
      key: "response-readiness-fixture",
      scoring: { key: "none", version: "1", method: "none", decimals: 0 },
      items: [
        { key: "multi", prompt: "Synthetic multiple choice", responseType: "multiple_choice", required: false, options: [{ key: "a", label: "A", value: "a" }, { key: "b", label: "B", value: 2 }] },
        { key: "number", prompt: "Synthetic number", responseType: "number", required: false, validation: { min: 1, max: 5 } },
        { key: "boolean", prompt: "Synthetic boolean", responseType: "boolean", required: false },
        { key: "text", prompt: "Synthetic text", responseType: "text", required: false, validation: { maxLength: 10 } },
        { key: "structured", prompt: "Synthetic structure", responseType: "structured", required: false, fields: [{ key: "amount", label: "Amount", type: "number", required: true }] },
      ],
    });
    expect(validateResponse(definition, { itemKey: "multi", state: "answered", rawValue: ["a", 2] })).toBeNull();
    expect(validateResponse(definition, { itemKey: "number", state: "answered", rawValue: 6 })).toMatch(/5 or less/);
    expect(validateResponse(definition, { itemKey: "boolean", state: "answered", rawValue: false })).toBeNull();
    expect(validateResponse(definition, { itemKey: "text", state: "not_collected", rawValue: null })).toBeNull();
    expect(validateResponse(definition, { itemKey: "structured", state: "answered", rawValue: { amount: 3 } })).toBeNull();
  });
});
