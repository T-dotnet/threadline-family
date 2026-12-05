import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const argumentsByName = new Map();
for (let index = 2; index < process.argv.length; index += 2) argumentsByName.set(process.argv[index], process.argv[index + 1]);
const youthPath = argumentsByName.get("--youth-fhir");
const caregiverPath = argumentsByName.get("--caregiver-fhir");
const normsPath = argumentsByName.get("--norms");
const outputDirectory = argumentsByName.get("--out");
if (!youthPath || !caregiverPath || !normsPath || !outputDirectory) throw new Error("Use --youth-fhir, --caregiver-fhir, --norms and --out.");

const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex").toUpperCase();
const readJsonWithHash = async (path) => {
  const buffer = await readFile(resolve(path));
  return { value: JSON.parse(buffer.toString("utf8")), sha256: sha256(buffer) };
};

function questionnaireItems(questionnaire) {
  const groups = questionnaire.item?.filter(({ type }) => type === "group") ?? [];
  const choices = groups.flatMap(({ item = [] }) => item).filter(({ type }) => type === "choice");
  if (choices.length !== 25) throw new Error("The authoritative RCADS-25 FHIR definition must contain 25 choice items.");
  for (const [index, item] of choices.entries()) {
    const options = item.answerOption?.map(({ valueCoding }) => valueCoding) ?? [];
    if (options.length !== 4 || options.some(({ code }, optionIndex) => Number(code) !== optionIndex)) throw new Error(`RCADS-25 item ${index + 1} does not use the governed 0 to 3 response set.`);
  }
  return choices;
}

function instructions(questionnaire) {
  return (questionnaire.item ?? []).filter((item) => item.type === "display" && typeof item.text === "string").map(itemText);
}

function itemText(item) { return item.text; }

function buildDefinition(form, questionnaire, sourceHash, norms) {
  const items = questionnaireItems(questionnaire);
  const prefix = form === "youth" ? "rcads25_y" : "rcads25_cg";
  const depressionNumbers = new Set([1, 4, 8, 10, 13, 15, 16, 19, 21, 24]);
  const keys = (numbers) => numbers.map((number) => `${prefix}_${String(number).padStart(2, "0")}`);
  const options = items[0].answerOption.map(({ valueCoding }) => ({ key: valueCoding.code, label: valueCoding.display, value: Number(valueCoding.code) }));
  return {
    schemaVersion: "1.0",
    key: form === "youth" ? "rcads-25-youth" : "rcads-25-caregiver",
    version: "ucla-digital-en-us-2024-07",
    status: "interim",
    displayName: form === "youth" ? "RCADS-25 Youth" : "RCADS-25 Caregiver",
    description: form === "youth" ? "Youth-reported anxiety and depression symptoms." : "Caregiver-reported anxiety and depression symptoms.",
    sourceCitation: "UCLA Child FIRST RCADS-25 authoritative digital administration definition and scoring resources.",
    rightsStatus: "private_demo_authorised",
    eligibleInformants: [form === "youth" ? "child" : "parent"],
    instructions: instructions(questionnaire),
    domains: [{ key: "depression", label: "Depression" }, { key: "anxiety", label: "Anxiety" }],
    items: items.map((item, index) => ({
      key: `${prefix}_${String(index + 1).padStart(2, "0")}`,
      domainKey: depressionNumbers.has(index + 1) ? "depression" : "anxiety",
      prompt: item.text,
      responseType: "single_choice",
      required: true,
      options,
    })),
    scoring: {
      key: form === "youth" ? "rcads25_youth_ucla_us" : "rcads25_caregiver_ucla_us",
      version: "3.1-us-norms-2023-12",
      method: "rcads25_raw_tscore",
      decimals: 0,
      rcads25: {
        depressionItemKeys: keys([1, 4, 8, 10, 13, 15, 16, 19, 21, 24]),
        anxietyItemKeys: keys([2, 3, 5, 6, 7, 9, 11, 12, 14, 17, 18, 20, 22, 23, 25]),
        missingPolicy: { method: "mean_prorate_round", depressionMaximumMissing: 2, anxietyMaximumMissing: 3 },
        standardisation: { referenceId: norms.referenceId, version: norms.version, tables: norms.forms[form] },
      },
    },
    restrictedSource: { fhirSha256: sourceHash, normSourceSha256: norms.sourceSha256 },
  };
}

const youth = await readJsonWithHash(youthPath);
const caregiver = await readJsonWithHash(caregiverPath);
const norms = (await readJsonWithHash(normsPath)).value;
if (norms.forms?.youth?.length !== 10 || norms.forms?.caregiver?.length !== 10) throw new Error("RCADS-25 norm extraction must provide ten tables for each form.");
const definitions = [buildDefinition("youth", youth.value, youth.sha256, norms), buildDefinition("caregiver", caregiver.value, caregiver.sha256, norms)];
await mkdir(resolve(outputDirectory), { recursive: true });
for (const definition of definitions) await writeFile(resolve(outputDirectory, `${definition.key}.json`), `${JSON.stringify(definition, null, 2)}\n`, "utf8");
const manifest = {
  generatedAt: new Date().toISOString(),
  activationStatus: "not_activated",
  permittedEnvironment: "private_synthetic_evaluation_only",
  sources: { youthFhirSha256: youth.sha256, caregiverFhirSha256: caregiver.sha256, normPdfSha256: norms.sourceSha256 },
  definitions: definitions.map(({ key, version, items, scoring }) => ({ key, version, itemCount: items.length, scoringKey: scoring.key, scoringVersion: scoring.version })),
};
await writeFile(resolve(outputDirectory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ outputDirectory: resolve(outputDirectory), ...manifest }));
