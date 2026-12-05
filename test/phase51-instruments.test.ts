import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { instrumentDefinitionSchema, scoreResponses } from "../src/domain/instrument";
import { summariseWfirsResponseStates } from "../src/domain/scientific-integrity";

function definition(name: string) { return instrumentDefinitionSchema.parse(JSON.parse(readFileSync(resolve(process.cwd(), `src/data/instruments/generated/${name}.json`), "utf8"))); }

describe("Phase 5.1 governed instruments", () => {
  it("validates all generated Tier A definitions", () => {
    expect([definition("wfirs-p"), definition("cgi-s"), definition("cgi-i")].map((item) => item.key)).toEqual(["wfirs-p","cgi-s","cgi-i"]);
  });

  it("keeps WFIRS-P not-applicable responses out of aggregates", () => {
    const instrument=definition("wfirs-p");
    const responses=instrument.items.map((item,index)=>({itemKey:item.key,state:"answered" as const,rawValue:index===0?"na":1}));
    const result=scoreResponses(instrument,"test-hash",responses);
    expect(result.answeredCounts.family_mean).toBe(instrument.items.filter((item)=>item.domainKey==="family").length-1);
    expect(result.values.family_mean).toBe(1);
  });

  it("keeps WFIRS-P missing and not-applicable states distinct without validating an incomplete score", () => {
    expect(summariseWfirsResponseStates(["answered", "nil", "not_collected", "not_applicable"], null)).toEqual({ answered: 1, missing: 2, notApplicable: 1, scoreEligible: false });
  });

  it("does not score CGI Not assessed as zero", () => {
    const instrument=definition("cgi-s");
    const result=scoreResponses(instrument,"test-hash",[{itemKey:instrument.items[0].key,state:"answered",rawValue:"0"}]);
    expect(result.values).toEqual({});
    expect(result.answeredCounts.score).toBe(0);
  });
});
