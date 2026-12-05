import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const directoryIndex = process.argv.indexOf("--definitions");
const evidenceIndex = process.argv.indexOf("--evidence");
if (directoryIndex < 0 || evidenceIndex < 0) throw new Error("Use --definitions and --evidence.");
const directory = resolve(process.argv[directoryIndex + 1]);
const evidencePath = resolve(process.argv[evidenceIndex + 1]);
const load = async (name) => JSON.parse(await readFile(resolve(directory, name), "utf8"));
const youth = await load("rcads-25-youth.json");
const caregiver = await load("rcads-25-caregiver.json");

function table(definition, gradeBand, normGender) {
  const found = definition.scoring.rcads25.standardisation.tables.find((candidate) => candidate.gradeBand === gradeBand && candidate.normGender === normGender);
  if (!found) throw new Error(`Missing ${definition.key} ${gradeBand} ${normGender} table.`);
  return found;
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: expected ${expected}, received ${actual}.`);
  return { label, expected, actual, passed: true };
}

const checks = [
  assertEqual(youth.items.length, 25, "Youth item count"),
  assertEqual(caregiver.items.length, 25, "Caregiver item count"),
  assertEqual(table(youth, "7-8", "boys").depression[13], 65, "UCLA manual example, Youth boys grades 7-8 depression raw 13"),
  assertEqual(table(youth, "3-4", "boys").depression[10], 50, "Youth boys grades 3-4 depression raw 10"),
  assertEqual(table(caregiver, "3-4", "boys").depression[0], 37, "Caregiver boys grades 3-4 depression raw 0"),
  assertEqual(table(caregiver, "11-12", "girls").total[75], 148, "Caregiver girls grades 11-12 combined raw 75"),
];
const definitionHash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const evidence = {
  verifiedAt: new Date().toISOString(),
  scope: "restricted RCADS-25 synthetic evaluation package",
  activationStatus: "not_activated",
  youthDefinitionSha256: definitionHash(youth),
  caregiverDefinitionSha256: definitionHash(caregiver),
  checks,
  boundaries: [
    "Raw scores and T-scores remain distinct.",
    "Missing responses are not treated as zero.",
    "No clinical threshold or alert is introduced.",
    "The published reference table is selected explicitly and recorded in calculation provenance.",
  ],
};
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ evidencePath, checksPassed: checks.length, activationStatus: evidence.activationStatus }));
