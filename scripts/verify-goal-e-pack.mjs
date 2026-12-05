import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packRoot = resolve(repositoryRoot, "test", "fixtures", "goal-e-v1.1");
const outputPath = resolve(repositoryRoot, "output", "goal-e1", "pack-verification.json");

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function check(name, passed, detail) {
  return { name, passed: Boolean(passed), detail };
}

const manifestBytes = await readFile(resolve(packRoot, "MANIFEST.json"));
const manifest = JSON.parse(manifestBytes.toString("utf8"));
const results = [];

for (const entry of manifest.files) {
  const bytes = await readFile(resolve(packRoot, entry.path));
  results.push(check(`manifest:${entry.path}`, bytes.length === entry.bytes && sha256(bytes) === entry.sha256, {
    expectedBytes: entry.bytes,
    actualBytes: bytes.length,
    expectedSha256: entry.sha256,
    actualSha256: sha256(bytes),
  }));
}

const fingerprintLines = (await readFile(resolve(packRoot, "documents", "FINGERPRINTS.sha256"), "utf8"))
  .split(/\r?\n/)
  .filter(Boolean);
for (const line of fingerprintLines) {
  const match = line.match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
  if (!match) {
    results.push(check(`fingerprint:${line}`, false, "Malformed fingerprint line"));
    continue;
  }
  const [, expected, filename] = match;
  const bytes = await readFile(resolve(packRoot, "documents", filename.trim()));
  results.push(check(`fingerprint:${filename.trim()}`, sha256(bytes) === expected.toLowerCase(), {
    expectedSha256: expected.toLowerCase(),
    actualSha256: sha256(bytes),
  }));
}

const patients = JSON.parse(await readFile(resolve(packRoot, "data", "goal-e-synthetic-patients-v1.1.json"), "utf8"));
const scripts = JSON.parse(await readFile(resolve(packRoot, "data", "goal-e-acceptance-scripts-v1.1.json"), "utf8"));
const states = JSON.parse(await readFile(resolve(packRoot, "data", "goal-e-starting-states-v1.1.json"), "utf8"));
const traceability = await readFile(resolve(packRoot, "data", "goal-e-traceability-matrix-v1.1.csv"), "utf8");

results.push(check("fixture namespace", patients.namespace === "goal-e-v1.1", patients.namespace));
results.push(check("eight isolated cases", patients.cases?.length === 8 && patients.cases.every((item) => item.externalId?.startsWith("goal-e-v1.1:")), patients.cases?.length));
results.push(check("47 scripts begin unexecuted", scripts.scripts?.length === 47 && scripts.scripts.every((item) => item.status === "not executed"), scripts.scripts?.length));
results.push(check("21 starting states", Object.keys(states.states ?? {}).length === 21, Object.keys(states.states ?? {}).length));
results.push(check("384 traceability records", traceability.trim().split(/\r?\n/).length - 1 === 384, traceability.trim().split(/\r?\n/).length - 1));

const output = {
  schema: "threadline.monitor.goal-e1.pack-verification.v1",
  generatedAt: new Date().toISOString(),
  packVersion: manifest.version,
  manifestSha256: sha256(manifestBytes),
  pythonRebuildExecuted: false,
  pythonRebuildLimitation: "No usable Python runtime is installed in the acceptance environment. Manifest and document hashes were independently verified with Node.js. Generator byte-for-byte rebuilding remains unexecuted.",
  passed: results.every((item) => item.passed),
  checks: results,
};

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ passed: output.passed, checks: results.length, manifestSha256: output.manifestSha256, outputPath }, null, 2));
if (!output.passed) process.exitCode = 1;
