import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const sourcePath = resolve("references/strategy/v2.1/FEATURE_REGISTER.csv");
const outputPath = resolve("docs/strategy/FEATURE_RECONCILIATION.csv");
const expectedHash = "2f73fe442323fc05440fdf19605ed05b4c4329d240a89b07f03bcb8e1d398512";
const baselineCommit = "fae8b67935e7628d9b380115f7941dcef016ebb8";
const sourceHashes = {
  "references/strategy/v2.1/README.md": "7b219bdfbcfb9dce4d62f6d1adfa1c227aa44afccc224650c4e18534f35f6209",
  "references/strategy/v2.1/STRATEGIC_DEVELOPMENT_MANDATE.md": "2ad379bf78837686abcbf1cbd188ba2b25e2f9f1a986dbc0b36b39bd2801b33e",
  "references/strategy/v2.1/FEATURE_REGISTER.csv": expectedHash,
  "references/strategy/v2.1/COMPETITIVE_BENCHMARK_v2.0_REFERENCE.pdf": "4e4e98b56f2beba2f6d1c1e09f402f9bfde22b81bc457ef26323de2ca43c319c",
};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"') quoted = true;
    else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += character;
  }
  if (field || row.length) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }
  const headers = rows.shift().map((header, index) => index === 0 ? header.replace(/^\uFEFF/, "") : header);
  return rows.filter((values) => values.some(Boolean)).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const verifiedAdditional = new Set([
  "01.08", "01.09", "01.10", "02.02", "03.03", "03.18", "03.19", "03.22", "03.23", "03.24",
  "10.08", "12.09", "14.08", "14.12", "15.10", "15.14",
]);

const partialAdditional = new Set([
  "09.12", "10.02", "10.12", "14.09", "14.11", "14.13", "14.14",
  "15.01", "15.03", "15.06", "15.21",
]);

const deferredAdditional = new Set(["13.19", "13.20"]);

function reconciledStatus(row) {
  if (row["Delivery status"] === "Excluded") return "Excluded";
  if (row["Delivery status"] === "Deferred") return "Deferred";
  if (row["Delivery status"] === "Blocked") return "Blocked";
  if (row["Delivery status"] === "Decision") return "Decision required";
  if (row["Delivery status"] === "Reported complete") return "Verified";
  if (verifiedAdditional.has(row.ID)) return "Verified";
  if (row["Delivery status"] === "Reported partial") return "Partial";
  if (partialAdditional.has(row.ID)) return "Partial";
  if (deferredAdditional.has(row.ID)) return "Deferred";
  return "Not started";
}

function evidence(row, status) {
  const id = row.ID;
  if (status === "Excluded" || status === "Deferred") return "docs/product/PRODUCT_SPEC.md; docs/planning/IMPLEMENTATION_PLAN.md";
  if (status === "Decision required") return "docs/governance/DECISION_LOG.md; docs/strategy/FEATURE_RECONCILIATION.md";
  if (status === "Blocked") return "docs/deployment/PRIVATE_DEMO_DEPLOYMENT.md; docs/governance/DECISION_LOG.md";
  if (id === "15.10") return "docs/governance/RESEARCH_TRANSLATION_REGISTER.md";
  if (id === "15.14") return "docs/governance/IP_PROVENANCE.md; AGENTS.md";
  if (id === "14.08") return "src/ui/brand.tsx; src/app/Shell.tsx; test/app.test.tsx";
  if (["03.22", "03.23", "03.24", "10.08", "14.12"].includes(id)) return "supabase/migrations/20261126000300_phase21_instrument_governance.sql; test/security.test.ts; docs/reports/PHASE_2_1_COMPLETION_REPORT.md";
  if (id.startsWith("03.") || ["01.08", "01.09", "01.10", "05.15", "07.16"].includes(id)) return "supabase/migrations/20261126000200_phase2_measurement_engine.sql; test/measurement-engine.test.ts; test/contracts.test.ts; docs/reports/PHASE_2_COMPLETION_REPORT.md";
  if (["04.01", "04.02", "10.01", "10.03", "10.04", "10.05", "10.06", "12.09"].includes(id)) return "supabase/migrations/20261126000100_phase1_foundation.sql; test/access.test.ts; test/security.test.ts; docs/phase-1/COMPLETION_REPORT.md";
  if (["02.01", "02.02", "02.03", "04.03"].includes(id)) return "src/app/ClinicianHome.tsx; src/app/Patients.tsx; src/app/PatientWorkspace.tsx; src/app/FamilyHome.tsx; test/app.test.tsx";
  if (id === "09.11" || id === "10.19") return "worker/index.ts; test/worker.test.ts; docs/deployment/PRIVATE_DEMO_DEPLOYMENT.md";
  if (id === "09.12" || id === "14.14" || id === "15.06") return "docs/architecture/TECHNICAL_ARCHITECTURE.md; docs/interoperability/EVIDENCE_PACKAGE_CONTRACT.md";
  if (id === "10.02" || id === "10.12") return "docs/security/SECURITY_BASELINE.md; docs/security/DATA_RESIDENCY.md";
  if (id.startsWith("15.")) return "references/strategy/v2.1/STRATEGIC_DEVELOPMENT_MANDATE.md; AGENTS.md";
  if (status === "Partial") return "Current implementation provides a subset; see phase completion reports and proposed phase gate.";
  return "No implementation evidence recorded at the reconciliation baseline.";
}

function sequencing(row, status) {
  if (status === "Verified" || status === "Partial") return "Retain current baseline; complete remaining acceptance in the approved phase shown by the source register.";
  if (status === "Excluded") return "Remain excluded unless the owner explicitly changes product scope.";
  if (status === "Deferred") return "Separate future approval after the core roadmap.";
  if (status === "Blocked") return "Parallel infrastructure task; does not block authorised product development.";
  if (status === "Decision required") return "Resolve through owner and clinical governance before implementation.";
  return row.Phase && row.Phase !== "–" ? `Proposed ${row.Phase}` : "Future approved phase only.";
}

function dependency(row, status) {
  const id = row.ID;
  if (status === "Verified" && !id.startsWith("15.")) return "None for the current synthetic demonstrator boundary; later clinical release gates still apply.";
  if (status === "Excluded") return "No dependency while exclusion remains accepted.";
  if (status === "Blocked") return "Cloudflare DNS zone access for monitor.threadline.com.au.";
  if (status === "Decision required") return "Owner decision, appointed clinical authority, or authoritative clinical source as applicable.";
  if (["03.12", "03.13", "03.14", "03.15", "03.16", "14.13"].includes(id)) return "Authoritative definition, licensing scope, scoring rights, and clinical review.";
  if (["09.13", "09.14", "09.15", "09.16", "13.03", "13.04", "14.14", "15.15", "15.16", "15.17", "15.18", "15.19", "15.20"].includes(id)) return "Supported partner interface, agreement, security review, sandbox access, and owner approval.";
  if (["15.05", "15.06", "15.07", "15.08", "15.09"].includes(id)) return "Authoritative SNAP-5 contract, instrument rights, consent model, and consortium or product agreement.";
  if (["15.10", "15.11", "15.12", "15.13", "15.14"].includes(id)) return "Governed research-to-product review; no research data access or collaboration is assumed.";
  if (row.Phase?.includes("7") || row.Priority === "Release") return "Clinical owner, privacy and regulatory review, operational readiness, and release approval.";
  if (status === "Deferred") return "Explicit owner approval and a validated need.";
  return "Current phase authorisation, required clinical or licensing review, and synthetic acceptance evidence.";
}

const sourceText = await readFile(sourcePath, "utf8");
const sourceHash = createHash("sha256").update(sourceText).digest("hex");
if (sourceHash !== expectedHash) throw new Error(`Unexpected source register hash: ${sourceHash}`);

for (const [path, expected] of Object.entries(sourceHashes)) {
  const actual = createHash("sha256").update(await readFile(resolve(path))).digest("hex");
  if (actual !== expected) throw new Error(`Unexpected source hash for ${path}: ${actual}`);
}

const rows = parseCsv(sourceText);
if (rows.length !== 269) throw new Error(`Expected 269 source rows, found ${rows.length}`);
if (new Set(rows.map(({ ID }) => ID)).size !== 269) throw new Error("Feature IDs are not unique");

const headers = ["ID", "Domain", "Feature", "Reconciled status", "Repository evidence", "Proposed sequencing", "Outstanding dependency", "Reconciled on", "Code baseline commit"];
const outputRows = rows.map((row) => {
  const status = reconciledStatus(row);
  return [row.ID, row.Domain, row.Feature, status, evidence(row, status), sequencing(row, status), dependency(row, status), "2026-11-26", baselineCommit];
});

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${headers.map(csvCell).join(",")}\n${outputRows.map((row) => row.map(csvCell).join(",")).join("\n")}\n`, "utf8");

const counts = outputRows.reduce((result, row) => {
  result[row[3]] = (result[row[3]] ?? 0) + 1;
  return result;
}, {});
console.log(JSON.stringify(counts, null, 2));
