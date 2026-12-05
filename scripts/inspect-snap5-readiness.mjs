import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const sourceIndex = process.argv.indexOf("--source");
const outputIndex = process.argv.indexOf("--out");
if (sourceIndex < 0 || outputIndex < 0) throw new Error("Use --source and --out.");
const source = resolve(process.argv[sourceIndex + 1]);
const output = resolve(process.argv[outputIndex + 1]);
const files = (await readdir(source)).filter((name) => name.endsWith(".json")).sort();
const forms = [];
for (const file of files) {
  const buffer = await readFile(resolve(source, file));
  const definition = JSON.parse(buffer.toString("utf8"));
  forms.push({
    file,
    formKey: definition.form_key,
    version: definition.version,
    reviewStatus: definition.review_status,
    ageGroup: definition.age_group,
    respondent: definition.respondent,
    itemCount: definition.items?.length ?? 0,
    domainCount: definition.domains?.length ?? 0,
    hasScoringMethodology: Boolean(definition.scoring),
    sha256: createHash("sha256").update(buffer).digest("hex"),
  });
}
if (forms.length !== 6) throw new Error(`Expected six SNAP-5 provisional forms, found ${forms.length}.`);
if (forms.some(({ reviewStatus }) => reviewStatus !== "provisional")) throw new Error("A SNAP-5 source is no longer provisional and requires a fresh governed review.");
if (forms.some(({ hasScoringMethodology }) => hasScoringMethodology)) throw new Error("A SNAP-5 source now contains scoring and requires independent authoritative verification before use.");
const manifest = {
  inspectedAt: new Date().toISOString(),
  sourceRepository: "Threadline-Org/snap5",
  sourceBoundary: "read_only",
  activationStatus: "blocked",
  blocker: "Authoritative versioned scoring methodology and evaluation-use approval are not present in the inspected definitions.",
  identityBoundary: "SNAP-5 remains distinct from SWAN, SNAP-IV and all historical measurements.",
  forms,
};
await writeFile(output, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ output, formCount: forms.length, activationStatus: manifest.activationStatus }));
