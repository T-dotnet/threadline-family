import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const required = [
  "docs/phase-0/FINDINGS.md",
  "docs/phase-0/REFERENCE_AUDIT.md",
  "docs/phase-0/INFRASTRUCTURE_PROPOSAL.md",
  "docs/phase-0/SCHEMA_PROPOSAL.md",
  "docs/phase-0/TEST_STRATEGY.md",
  "docs/phase-0/BLOCKERS_AND_DECISIONS.md",
  "docs/architecture/TECHNICAL_ARCHITECTURE.md",
  "docs/planning/IMPLEMENTATION_PLAN.md",
  "docs/governance/DECISION_LOG.md",
  "docs/governance/IP_PROVENANCE.md",
  "docs/interoperability/EVIDENCE_PACKAGE_CONTRACT.md"
];

export async function validatePhase0() {
  const errors = [];
  for (const path of required) {
    try {
      if (!(await stat(join(root, path))).isFile()) errors.push(`${path} is not a file`);
    } catch {
      errors.push(`${path} is missing`);
    }
  }

  const manifestPath = join(root, "docs/specification/manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  for (const [name, hashes] of Object.entries(manifest.files)) {
    const bytes = await readFile(join(root, "docs/specification", name));
    // Git may materialise text files with CRLF on Windows. The specification
    // manifest records canonical repository bytes, so normalise checkout line
    // endings before verifying the immutable content hash.
    const canonicalBytes = Buffer.from(bytes.toString("utf8").replaceAll("\r\n", "\n"), "utf8");
    const actual = createHash("sha256").update(canonicalBytes).digest("hex");
    if (actual !== hashes.repositorySha256) errors.push(`Specification checksum mismatch: ${name}`);
  }

  const forbidden = [".env", ".dev.vars"];
  async function walk(dir) {
    for (const name of await readdir(dir)) {
      if (name === ".git" || name === "node_modules") continue;
      const path = join(dir, name);
      const info = await stat(path);
      if (info.isDirectory()) await walk(path);
      else {
        const rel = relative(root, path).replaceAll("\\", "/");
        if (forbidden.some((entry) => rel === entry || rel.endsWith(`/${entry}`))) {
          errors.push(`Provisioning or secret-bearing file is not allowed in Phase 0: ${rel}`);
        }
      }
    }
  }
  await walk(root);

  const audit = await readFile(join(root, "docs/phase-0/REFERENCE_AUDIT.md"), "utf8");
  for (const sha of [
    "079e79c76f46754f20a1031b6401da73daa06a64",
    "692f4468edccf83340d978d9978218a675465763"
  ]) {
    if (!audit.includes(sha)) errors.push(`Reference commit is not pinned in the audit: ${sha}`);
  }

  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = await validatePhase0();
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else {
    console.log("Phase 0 validation passed.");
  }
}

