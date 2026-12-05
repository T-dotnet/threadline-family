import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import wfirsSource from "../src/data/instruments/generated/wfirs-p.json";
import { interimSwanDefinition } from "../src/data/instruments/swan";
import { instrumentDefinitionSchema, scoreResponses, validateForSubmission, type InstrumentDefinition, type MeasurementResponse } from "../src/domain/instrument";

type FixtureRecord = {
  recordId: string;
  instrument: string;
  responses: Record<string, number | string | null>;
  fixtureExpected: Record<string, any>;
};

const root = resolve(process.cwd(), "test", "fixtures", "goal-e-v1.1");
const fixture = JSON.parse(readFileSync(resolve(root, "data", "goal-e-synthetic-patients-v1.1.json"), "utf8"));
const startingStates = JSON.parse(readFileSync(resolve(root, "data", "goal-e-starting-states-v1.1.json"), "utf8"));
const wfirsDefinition = instrumentDefinitionSchema.parse(wfirsSource) as InstrumentDefinition;

function records(instrument: string): FixtureRecord[] {
  const found: FixtureRecord[] = [];
  function visit(value: unknown) {
    if (!value || typeof value !== "object") return;
    if (!Array.isArray(value) && (value as any).instrument === instrument && (value as any).fixtureExpected) found.push(value as FixtureRecord);
    if (Array.isArray(value)) value.forEach(visit);
    else Object.values(value).forEach(visit);
  }
  visit(fixture);
  return found;
}

function responsesFor(record: FixtureRecord): MeasurementResponse[] {
  return Object.entries(record.responses).map(([itemKey, rawValue]) => ({
    itemKey,
    state: rawValue === null ? "not_collected" : "answered",
    rawValue,
  }));
}

function canonicalHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value, Object.keys(value as object).sort())).digest("hex");
}

describe("Goal E v1.1 portable acceptance fixtures", () => {
  it("keeps all eight cases inside the isolated Goal E namespace", () => {
    expect(fixture.namespace).toBe("goal-e-v1.1");
    expect(fixture.cases).toHaveLength(8);
    for (const item of fixture.cases) {
      expect(item.externalId).toBe(`goal-e-v1.1:${item.caseId}`);
      expect(item.child.name).toMatch(/\(synthetic, Goal E\)$/);
    }
  });

  it("defines 21 reproducible reset states without referring to curated showcase identifiers", () => {
    expect(Object.keys(startingStates.states)).toHaveLength(21);
    expect(startingStates.namespace).toBe("goal-e-v1.1");
    expect(startingStates.commonResetProcedure.join(" ")).toContain("Delete only records whose external ID starts with 'goal-e-v1.1:'");
    const first = canonicalHash(startingStates.states["ST-01"]);
    const resetClone = structuredClone(startingStates.states["ST-01"]);
    expect(canonicalHash(resetClone)).toBe(first);
  });

  it("matches all 32 SWAN fixture expectations with the production scorer", () => {
    const swanRecords = records("swan");
    expect(swanRecords).toHaveLength(32);
    for (const record of swanRecords) {
      const responses = responsesFor(record);
      if (record.fixtureExpected.submissionAccepted) {
        const result = scoreResponses(interimSwanDefinition, "goal-e-fixture-definition-hash", responses);
        expect(result.values, record.recordId).toEqual(record.fixtureExpected.scores);
        expect(result.answeredCounts, record.recordId).toEqual(record.fixtureExpected.answeredCounts);
      } else {
        expect(validateForSubmission(interimSwanDefinition, responses).length, record.recordId).toBeGreaterThan(0);
        expect(() => scoreResponses(interimSwanDefinition, "goal-e-fixture-definition-hash", responses), record.recordId).toThrow();
      }
    }
  });

  it("matches all complete WFIRS-P expectations and refuses the explicit blank without recoding it", () => {
    const wfirsRecords = records("wfirs-p");
    expect(wfirsRecords).toHaveLength(11);
    for (const record of wfirsRecords) {
      const responses = responsesFor(record);
      const blankItems = Object.entries(record.responses).filter(([, value]) => value === null).map(([key]) => key);
      if (blankItems.length) {
        expect(blankItems).toEqual(record.fixtureExpected.blankHandling.blankItems);
        expect(validateForSubmission(wfirsDefinition, responses).join(" ")).toContain("requires an answer for scoring");
        expect(() => scoreResponses(wfirsDefinition, "goal-e-fixture-definition-hash", responses)).toThrow();
        continue;
      }
      const result = scoreResponses(wfirsDefinition, "goal-e-fixture-definition-hash", responses);
      for (const [domain, expected] of Object.entries<any>(record.fixtureExpected.outputs)) {
        expect(result.values[`${domain}_mean`], `${record.recordId}:${domain}:mean`).toBe(expected.mean);
        expect(result.values[`${domain}_total`], `${record.recordId}:${domain}:total`).toBe(expected.total);
        expect(result.values[`${domain}_count_2_or_3`], `${record.recordId}:${domain}:count`).toBe(expected.countRated2or3);
        expect(result.answeredCounts[`${domain}_mean`], `${record.recordId}:${domain}:answered`).toBe(expected.answeredNumeric);
      }
    }
  });
});
