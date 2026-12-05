import { readFileSync, writeFileSync } from "node:fs";

const sourcePath = new URL("../docs/strategy/FEATURE_RECONCILIATION.csv", import.meta.url);
const deltaPath = new URL("../docs/reports/GOAL_C_BENCHMARK_DELTA.csv", import.meta.url);

function parseCsv(text) {
  const rows = []; let row = []; let field = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += char;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  const headers = rows.shift();
  return { headers, records: rows.filter((values) => values.some(Boolean)).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]))) };
}

function csvCell(value) { const text = String(value ?? ""); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
function serialize(headers, records) { return `${headers.map(csvCell).join(",")}\r\n${records.map((record) => headers.map((header) => csvCell(record[header])).join(",")).join("\r\n")}\r\n`; }

const evidence = "src/domain/exchange-producers.ts; src/domain/partner-api-security.ts; src/domain/synthetic-contract-receiver.ts; src/domain/structured-review-exchange.ts; src/domain/fhir-r4.ts; src/domain/smart-launch.ts; src/domain/secure-messaging.ts; supabase/migrations/20261127001300_goal_c_connected_ecosystem.sql; test/goal-c-interoperability.test.ts; test/goal-c-fhir-smart.test.ts; supabase/tests/goal_c_connected_ecosystem.sql; output/goal-c/database-tests.json";
const dispositions = {
  "01.06": ["Partial", "The optional direct Measurement Exchange 1.0 path now has an executable reference producer, signed isolated HTTP transfer tests, exact identity matching, idempotency, unsupported-version rejection, correction and withdrawal controls.", "Authoritative SNAP-5 definition, content rights, a supported live SNAP-5 producer interface and product agreement remain unavailable."],
  "09.02": ["Partial", "Approved Goal B clinician report types remain eligible for the existing synthetic REF^I12 lifecycle, and acknowledgement correlation is now executable and independently tested.", "Live recipient directory, HealthLink connectivity, compliance testing and commercial approval remain deferred."],
  "09.12": ["Verified", "Versioned contracts now have executable producer and receiver implementations, signed partner requests, scoped authorisation, replay protection, idempotency, rate limiting, structured error responses and persistent audit foundations.", "No public or production partner endpoint is enabled; deployment remains a separately governed external release gate."],
  "09.13": ["Partial", "Synthetic secure messaging now verifies approved report construction, encoded PDF limits, recipient correlation, positive and negative acknowledgements, retry, duplicate, failure and amended-report boundaries.", "HealthLink conformance and live transport remain external dependencies."],
  "09.14": ["Partial", "A provider-independent Structured Review Return 1.0 contract now supports clinician and patient identity, authority, factual data, source attribution, version compatibility, duplicate prevention and correction lineage with persistence foundations.", "The proprietary SmartForms interface, commercial feasibility, provider sandbox and supported dual-filing behaviour remain unconfirmed."],
  "09.15": ["Partial", "A local SMART App Launch 2.2 foundation now validates discovery, HTTPS endpoints, S256 PKCE, state, scoped authorisation, patient context, token boundaries, expiry and revocation against synthetic tests.", "No clinical software vendor profile, registration, sandbox, target scopes or conformance testing is available."],
  "13.02": ["Partial", "FHIR mappings use only internal Monitor codes, explicit uncoded text and one authoritative HL7 condition-status system. Tests reject invented LOINC or SNOMED CT mappings.", "Authoritative Australian terminology mapping requires licensed terminology access, clinical terminology review and a supported target implementation guide."],
  "13.03": ["Partial", "Executable FHIR R4 collection mapping covers Patient, Practitioner, Questionnaire, QuestionnaireResponse, Observation, MedicationStatement, Condition, CarePlan, DiagnosticReport, DocumentReference, Provenance and Consent with internal reference validation.", "This is an internal R4 representation, not conformance to an Australian or vendor implementation guide."],
  "13.04": ["Verified", "Partner authentication foundations implement HMAC request signing, partner identity, scoped credentials, validity and revocation, request validation, replay protection, idempotency, rate limits, auditable digests and failure codes. Local HTTP boundary tests exercise valid and failed exchanges.", "Production exposure is intentionally prohibited and remains subject to partner agreement, security review and release approval."],
  "15.05": ["Partial", "The voluntary SNAP ecosystem path now has an executable Measurement Exchange producer reference and precise producer handover while preserving independent operation and explicit interim SWAN identity.", "Authoritative SNAP-5 content, rights and supported live interface remain unavailable."],
  "15.16": ["Partial", "The complete synthetic Inform lifecycle now includes correlated HL7-shaped acknowledgements and all approved clinician report purposes without equating receipt with reading.", "Live HealthLink directory, connectivity, compliance and provisioning remain deferred."],
  "15.17": ["Partial", "The Contribute foundation now has an executable versioned structured review return, signed transfer boundary, validation, provenance, duplicate prevention, correction handling and governed persistence.", "HealthLink must confirm a supported SmartForms interface and commercial scope before provider-specific implementation."],
  "15.18": ["Partial", "The Interact foundation now has executable SMART discovery and launch security controls plus validated internal FHIR R4 mappings in a local synthetic environment.", "Vendor registration, supported profiles, scopes, sandbox and conformance testing remain external."],
  "15.19": ["Partial", "Persistent synthetic partner and credential lifecycle records now separate technical readiness from deployment approval. Production endpoints remain absent and all live gates remain explicit.", "Named partner agreements, privacy and security review, target conformance, commercial terms and product-owner deployment approval remain required."],
};

const parsed = parseCsv(readFileSync(sourcePath, "utf8"));
for (const header of ["Goal C classification", "Goal C rationale", "Goal C evidence"]) if (!parsed.headers.includes(header)) parsed.headers.push(header);
const delta = [];
for (const record of parsed.records) {
  const disposition = dispositions[record.ID];
  if (disposition) {
    const previous = record["Reconciled status"];
    record["Reconciled status"] = disposition[0];
    record["Goal C classification"] = disposition[0];
    record["Goal C rationale"] = `${disposition[1]} Remaining dependency: ${disposition[2]}`;
    record["Goal C evidence"] = evidence;
    delta.push({ ID: record.ID, Feature: record.Feature, "Previous status": previous, "Goal C status": disposition[0], "Implemented disposition": disposition[1], "Remaining dependency": disposition[2], Evidence: evidence });
  } else {
    record["Goal C classification"] = "Out of Goal C scope, governed disposition retained";
    record["Goal C rationale"] = "Goal C introduced no new executed evidence requiring a status change for this requirement.";
    record["Goal C evidence"] = record["Goal B evidence"] || record["Goal A evidence"] || record["Phase 7.5G evidence"] || record["Repository evidence"];
  }
}
if (parsed.records.length !== 269) throw new Error(`Expected 269 benchmark rows, found ${parsed.records.length}`);
writeFileSync(sourcePath, serialize(parsed.headers, parsed.records));
const deltaHeaders = ["ID","Feature","Previous status","Goal C status","Implemented disposition","Remaining dependency","Evidence"];
writeFileSync(deltaPath, serialize(deltaHeaders, delta));
console.log(JSON.stringify({ rows: parsed.records.length, changed: delta.length }));
