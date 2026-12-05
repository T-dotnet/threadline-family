export interface PromisLookupEntry { tScore: number; standardError?: number }

export function scoreCompletePromisResponses(responses: Array<number | null>, lookup: Record<number, PromisLookupEntry>): { status: "scored_table"; raw: number; tScore: number; standardError: number | null; externalTransmission: false } | { status: "not_scored_incomplete"; prorated: false; externalTransmission: false } {
  if (responses.some((value) => value === null)) return { status: "not_scored_incomplete", prorated: false, externalTransmission: false };
  if (responses.some((value) => !Number.isInteger(value) || (value as number) < 1 || (value as number) > 5)) throw new Error("PROMIS responses must be whole numbers from 1 to 5.");
  const raw = (responses as number[]).reduce((total, value) => total + value, 0);
  const entry = lookup[raw];
  if (!entry) throw new Error("The approved form-specific score table does not contain this raw score.");
  return { status: "scored_table", raw, tScore: entry.tScore, standardError: entry.standardError ?? null, externalTransmission: false };
}

export function measurementErrorFromReliability(sd: number, reliability: number, reliabilityType: string) {
  if (reliabilityType !== "test_retest") return { rci: null, reason: "test-retest reliability required" } as const;
  if (!Number.isFinite(sd) || sd <= 0 || !Number.isFinite(reliability) || reliability < 0 || reliability > 1) throw new Error("A valid standard deviation and reliability are required.");
  const sem = sd * Math.sqrt(1 - reliability);
  const sDiff = Math.sqrt(2) * sem;
  return { sem, sDiff, critical95: 1.96 * sDiff };
}

export function compareScoresWithStandardError(t1: number, se1: number, t2: number, se2: number) {
  if (![t1, se1, t2, se2].every(Number.isFinite) || se1 < 0 || se2 < 0) throw new Error("Valid scores and standard errors are required.");
  const difference = t2 - t1;
  const seDiff = Math.sqrt(se1 ** 2 + se2 ** 2);
  return { difference, seDiff, ratio: seDiff === 0 ? null : difference / seDiff, label: null };
}

export function compatibleRawDifference(input: { first: number; second: number; firstInformant: string; secondInformant: string; firstInstrument: string; secondInstrument: string; firstVersion: string; secondVersion: string; firstScoring: string; secondScoring: string }) {
  const compatible = input.firstInformant === input.secondInformant && input.firstInstrument === input.secondInstrument && input.firstVersion === input.secondVersion && input.firstScoring === input.secondScoring;
  return compatible ? { comparison: input.second - input.first, reason: null } : { comparison: null, reason: "incompatible series (D-104)" };
}

export function summariseWfirsResponseStates(states: Array<"answered" | "nil" | "not_applicable" | "not_collected">, minimumAnswered: number | null) {
  const answered = states.filter((state) => state === "answered").length;
  const notApplicable = states.filter((state) => state === "not_applicable").length;
  const missing = states.filter((state) => state === "nil" || state === "not_collected").length;
  return { answered, notApplicable, missing, scoreEligible: minimumAnswered !== null && answered >= minimumAnswered };
}
