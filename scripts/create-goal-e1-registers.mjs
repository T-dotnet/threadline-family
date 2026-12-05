import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const reports = resolve(root, "docs", "reports");
const scriptsSource = JSON.parse(await readFile(resolve(root, "test", "fixtures", "goal-e-v1.1", "data", "goal-e-acceptance-scripts-v1.1.json"), "utf8"));
const traceRows = parseCsv(await readFile(resolve(root, "test", "fixtures", "goal-e-v1.1", "data", "goal-e-traceability-matrix-v1.1.csv"), "utf8"));
const benchmarkRows = parseCsv(await readFile(resolve(root, "docs", "strategy", "FEATURE_RECONCILIATION.csv"), "utf8"));

const humanPending = new Set(["AS-01", "AS-04", "AS-11", "AS-19", "AS-20", "AS-29", "AS-30", "AS-40", "AS-47"]);
const crossProduct = new Set(["AS-03", "AS-30", "AS-37", "AS-38", "AS-39", "AS-40", "AS-41", "AS-42", "AS-43", "AS-44", "AS-45", "AS-46"]);
const fullyBlocked = new Set(["AS-39", "AS-40", "AS-41"]);
const freshSnap5 = new Set(["AS-37", "AS-40", "AS-41", "AS-44", "AS-45", "AS-46"]);

const evidence = {
  "AS-01": "output/goal-e1/browser-acceptance.json; src/app/ClinicianHome.tsx; test/story-first.test.ts",
  "AS-02": "test/account-lifecycle-ui.test.tsx; test/store.test.ts; supabase/tests/phase71_account_lifecycle.sql",
  "AS-03": "test/contracts.test.ts; test/longitudinal.test.ts; supabase/tests/phase63_evidence_continuity.sql",
  "AS-04": "output/goal-e1/browser-acceptance.json; test/story-first.test.ts; scripts/verify-goal-d4r-story-first.mjs",
  "AS-05": "test/goal-e-fixtures.test.ts; test/measurement-engine.test.ts; supabase/tests/phase2_measurement_engine.sql",
  "AS-06": "test/goal-e-fixtures.test.ts; test/collection.test.ts; test/longitudinal.test.ts",
  "AS-07": "test/goal-d2-clinical-domains.test.ts; test/access.test.ts; supabase/tests/goal_b_family_clinician.sql",
  "AS-08": "test/goal-e-fixtures.test.ts; src/domain/instrument.ts; supabase/tests/goal_a_clinical_functionality.sql",
  "AS-09": "test/phase51-instruments.test.ts; supabase/tests/phase21_instrument_governance.sql; output/goal-e1/browser-acceptance.json",
  "AS-10": "test/monitoring.test.ts; test/communications.test.ts; supabase/tests/phase53_communications.sql",
  "AS-11": "test/collection.test.ts; test/measurement-engine.test.ts; human timing not executed",
  "AS-12": "test/monitoring.test.ts; supabase/tests/phase3_collection.sql",
  "AS-13": "test/goal-a-clinical.test.ts; test/goal-a-clinical-ui.test.tsx; supabase/tests/goal_a_clinical_functionality.sql",
  "AS-14": "test/goal-a-clinical.test.ts; test/goal-d2-clinical-domains.test.ts; supabase/tests/goal_a_clinical_functionality.sql",
  "AS-15": "test/growth.test.ts; test/goal-d2-1-scientific-integrity.test.ts; supabase/tests/goal_d2_1_scientific_reconciliation.sql",
  "AS-16": "test/goal-a-clinical.test.ts; test/goal-d2-clinical-domains.test.ts",
  "AS-17": "test/goal-d2-clinical-domains.test.ts; supabase/tests/goal_d2_final_functional_completion.sql",
  "AS-18": "test/longitudinal.test.ts; test/story-first.test.ts; output/goal-e1/browser-acceptance.json",
  "AS-19": "test/goal-a-clinical.test.ts; test/story-first.test.ts; human findability not executed",
  "AS-20": "test/review.test.ts; test/goal-a-clinical-ui.test.tsx; supabase/tests/phase5_clinical_reviews.sql",
  "AS-21": "test/goal-b-family-clinician.test.ts; test/account-lifecycle-ui.test.tsx; output/goal-e1/browser-acceptance.json",
  "AS-22": "test/access.test.ts; test/security.test.ts; test/phase75-security.test.ts; cumulative pgTAP",
  "AS-23": "test/communications.test.ts; supabase/tests/phase53_communications.sql; output/goal-e1/browser-acceptance.json",
  "AS-24": "test/account-lifecycle-ui.test.tsx; test/goal-d-platform-operations.test.ts; supabase/tests/phase72_structured_export.sql",
  "AS-25": "test/contracts.test.ts; test/goal-c-interoperability.test.ts; test/secure-messaging.test.ts",
  "AS-26": "test/longitudinal.test.ts; supabase/tests/phase75g_final_corrections.sql",
  "AS-27": "test/account-lifecycle-ui.test.tsx; test/goal-b-family-clinician.test.ts; supabase/tests/phase71_account_lifecycle.sql",
  "AS-28": "docs/product/PRODUCT_SPEC.md; test/app.test.tsx; Goal E browser route inventory",
  "AS-29": "output/goal-e1/browser-acceptance.json; test/goal-d-accessibility.test.tsx; human study not executed",
  "AS-30": "test/goal-d4-thread-experience.test.tsx; test/goal-d3-thread.test.ts; Navigator and three-product review pending",
  "AS-31": "test/professional-report.test.ts; test/review.test.ts; supabase/tests/phase5_clinical_reviews.sql",
  "AS-32": "test/professional-report.test.ts; test/review.test.ts; supabase/tests/phase5_clinical_reviews.sql",
  "AS-33": "test/professional-report.test.ts; supabase/tests/goal_d2_final_functional_completion.sql",
  "AS-34": "test/professional-report.test.ts; supabase/tests/goal_d2_final_functional_completion.sql",
  "AS-35": "test/professional-report.test.ts; supabase/migrations/20261128001100_goal_d4c_feature_closure.sql",
  "AS-36": "test/professional-report.test.ts; test/contracts.test.ts",
  "AS-37": "test/contracts.test.ts; docs/reports/GOAL_D3B_LIVE_ACCEPTANCE.json; Navigator and fresh L2 pending",
  "AS-38": "scripts/verify-goal-e-pack.mjs; test/contracts.test.ts; Navigator transfer pending",
  "AS-39": "Navigator approval and application execution unavailable",
  "AS-40": "docs/reports/GOAL_D3B_LIVE_ACCEPTANCE.json; fresh L2 and human review unexecuted",
  "AS-41": "docs/reports/GOAL_D3B_LIVE_ACCEPTANCE.json; Navigator path unavailable",
  "AS-42": "output/goal-e1/browser-acceptance.json; test/goal-d3-thread.test.ts; Navigator connection pending",
  "AS-43": "test/contracts.test.ts; test/goal-d3-thread.test.ts; Navigator application unavailable",
  "AS-44": "test/goal-d3-thread.test.ts; test/access.test.ts; fresh three-product execution pending",
  "AS-45": "test/thread-sync-worker.test.ts; test/goal-d3-thread.test.ts; docs/reports/GOAL_D3B_LIVE_ACCEPTANCE.json",
  "AS-46": "test/goal-d2-1-scientific-integrity.test.ts; test/contracts.test.ts; cross-product clinical review pending",
  "AS-47": "docs/reports/GOAL_E1_TEST_RESULTS.md; human and clinical sign-off pending",
};

const acceptanceRows = scriptsSource.scripts.map((script) => {
  const hasClinical = Boolean(script.components?.clinical);
  const blocked = fullyBlocked.has(script.id);
  const partial = crossProduct.has(script.id) || humanPending.has(script.id);
  const technicalResult = blocked ? "Blocked by unavailable product or approval" : partial ? "Partially executed" : "Passed";
  const overallResult = blocked ? "Blocked" : partial ? "Partial" : hasClinical ? "Technical pass, clinical review pending" : "Passed";
  const browserMode = script.executionMode.includes("browser inspection");
  const automatedMode = script.executionMode.includes("automated");
  return {
    script_id: script.id,
    title: script.id === "AS-47" ? "Five-pillar acceptance review" : script.title,
    products: script.products.join("; "),
    starting_state: script.startingState,
    technical_result: technicalResult,
    automated_result: automatedMode ? (crossProduct.has(script.id) ? "Monitor or contract portion passed; genuine cross-product portion pending" : "Passed") : "Not applicable",
    browser_result: browserMode ? (crossProduct.has(script.id) ? "Monitor portion passed or reused; unavailable product portion not executed" : "Passed with current or applicable preserved evidence") : "Not applicable",
    human_usability_result: humanPending.has(script.id) ? "Not executed" : "Not applicable",
    clinical_result: hasClinical ? "Pending clinical review" : "Not applicable",
    snap5_lane_result: freshSnap5.has(script.id) ? "L1 contract evidence passed; fresh L2 unexecuted; L3 blocked by definition and licence" : "Not applicable",
    overall_result: overallResult,
    evidence: evidence[script.id] ?? "Cumulative application and database verification",
    outstanding_dependency: dependencyFor(script),
  };
});

const traceHeader = traceRows[0];
const trace = new Map(traceRows.slice(1).filter((row) => row[0] === "Monitor benchmark").map((row) => [row[1], Object.fromEntries(traceHeader.map((key, index) => [key, row[index] ?? ""]))]));
const benchmarkHeader = benchmarkRows[0];
const benchmark = benchmarkRows.slice(1).map((row) => Object.fromEntries(benchmarkHeader.map((key, index) => [key, row[index] ?? ""])));
const benchmarkResultRows = benchmark.map((item) => {
  const traced = trace.get(item.ID);
  const tests = traced?.tests ?? "";
  const dependencies = [traced?.engineeringRemaining, traced?.externalDependency, traced?.clinicalReview, item["Outstanding dependency"]].filter(Boolean).join(" | ");
  return {
    requirement_id: item.ID,
    domain: item.Domain,
    feature: item.Feature,
    canonical_status_before: item["Reconciled status"],
    canonical_status_after: item["Reconciled status"],
    status_change: "None",
    goal_e1_disposition: item["Reconciled status"] === "Excluded" ? "Approved exclusion preserved" : item["Reconciled status"] === "Verified" ? "Verified status retained with cumulative evidence" : "Existing governed status retained",
    acceptance_scripts: tests,
    evidence: tests ? tests.split(";").map((id) => evidence[id.trim()] ?? id.trim()).join(" | ") : item["Repository evidence"],
    remaining_dependency: dependencies || "None recorded",
  };
});

const defects = [
  { defect_id: "E1-001", severity: "2", area: "Family sharing accessibility", finding: "The family sharing and care-team subview had no page-level heading.", cause: "The Story First auxiliary branch rendered cards after a back control without a semantic h1.", remediation: "Added a screen-reader heading naming the child and active auxiliary view.", regression_evidence: "output/goal-e1/browser-acceptance.json: anika-family-sharing-mobile", status: "Resolved" },
  { defect_id: "E1-002", severity: "2", area: "Instrument Library contrast", finding: "The small uppercase section label did not meet automated contrast expectations on the workspace background.", cause: "Primary emerald was used for small text on the tinted workspace surface.", remediation: "Changed the label to the approved heading colour while preserving typography and hierarchy.", regression_evidence: "output/goal-e1/browser-acceptance.json: instrument-library-desktop", status: "Resolved" },
  { defect_id: "E1-003", severity: "2", area: "Communications contrast", finding: "The transactional communications section label did not meet automated contrast expectations.", cause: "Primary emerald was used for small text on the tinted workspace surface.", remediation: "Changed the label to the approved heading colour and retained the established layout.", regression_evidence: "output/goal-e1/browser-acceptance.json: communications-desktop", status: "Resolved" },
  { defect_id: "E1-004", severity: "2", area: "Communications semantics", finding: "The template selector declared role list but its button children did not declare listitem roles.", cause: "A visual button group was assigned an incompatible ARIA list role.", remediation: "Changed the container to a named ARIA group.", regression_evidence: "output/goal-e1/browser-acceptance.json: communications-desktop", status: "Resolved" },
  { defect_id: "E1-005", severity: "3", area: "Permanent product governance", finding: "Several active specifications still described the superseded four-pillar model after Goal D4R approved five permanent pillars.", cause: "D4R updated the repository instructions and reports but not every permanent specification sentence.", remediation: "Reconciled the active product, UX, architecture, measurement, interoperability and implementation documents without rewriting historical decisions.", regression_evidence: "docs/governance/DECISION_LOG.md D-239", status: "Resolved" },
];

await writeFile(resolve(reports, "GOAL_E1_ACCEPTANCE_RESULTS.csv"), csv(acceptanceRows));
await writeFile(resolve(reports, "GOAL_E1_BENCHMARK_RECONCILIATION.csv"), csv(benchmarkResultRows));
await writeFile(resolve(reports, "GOAL_E1_DEFECT_AND_REMEDIATION_REGISTER.csv"), csv(defects));

console.log(JSON.stringify({ acceptanceScripts: acceptanceRows.length, benchmarkRequirements: benchmarkResultRows.length, defects: defects.length }, null, 2));

function dependencyFor(script) {
  const dependencies = [];
  if (humanPending.has(script.id)) dependencies.push("Human usability execution");
  if (script.components?.clinical) dependencies.push("Clinical advisor review");
  if (script.products.includes("navigator")) dependencies.push("Navigator approval and executable environment");
  if (freshSnap5.has(script.id)) dependencies.push("Secure credentials for a fresh L2 run");
  if (freshSnap5.has(script.id)) dependencies.push("Authoritative SNAP-5 definition and licence for L3");
  return dependencies.length ? dependencies.join("; ") : "None inside the standalone synthetic technical boundary";
}

function csv(rows) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  return `${headers.map(quote).join(",")}\n${rows.map((row) => headers.map((key) => quote(row[key])).join(",")).join("\n")}\n`;
}

function quote(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { value += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else value += character;
    } else if (character === '"') quoted = true;
    else if (character === ",") { row.push(value); value = ""; }
    else if (character === "\n") { row.push(value.replace(/\r$/, "")); rows.push(row); row = []; value = ""; }
    else value += character;
  }
  if (value || row.length) { row.push(value); rows.push(row); }
  return rows;
}
