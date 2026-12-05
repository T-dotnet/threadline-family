import { readFileSync, writeFileSync } from "node:fs";

const registerPath = "docs/strategy/FEATURE_RECONCILIATION.csv";
const rows = parseCsv(readFileSync(registerPath, "utf8"));
if (rows.length !== 269) throw new Error(`Expected 269 requirements, found ${rows.length}`);

const impacted = new Map([
  ["03.02", ["Verified", "C09", "The production database scorer is now exercised through an administrator-only verification RPC and the live SWAN vector passed with domain means 0 and answered counts 9 of 9."]],
  ["03.04", ["Verified", "F03 S05", "Teacher collection now requires a versioned database-recorded participation acknowledgement, validates the observation date and preserves the individual teacher identity."]],
  ["03.20", ["Verified", "C02 C03 C04", "Instrument, version, scorer, subscale, informant and individual rater are separate compatibility dimensions in review preparation, application trajectories and reports."]],
  ["06.06", ["Verified", "C05 C06", "BMI and age are calculated at the database boundary. Browser-supplied BMI, age, z-scores and centiles are ignored, and valid raw records survive unavailable reference calculations."]],
  ["06.07", ["Partial", "C05 C06", "Height is retained with server-derived age, but authoritative server-controlled CDC centile calculation is deliberately unavailable pending independent validation and clinical approval."]],
  ["06.08", ["Partial", "C05 C06", "Weight is retained with server-derived age, but authoritative server-controlled CDC centile calculation is deliberately unavailable pending independent validation and clinical approval."]],
  ["07.01", ["Verified", "C03 C04", "Trajectories now use compatible individual-rater series, instrument ranges, negative values and elapsed-time date positioning."]],
  ["07.02", ["Verified", "C03 C04", "Measurement chart positions are calculated from actual elapsed dates rather than ordinal spacing."]],
  ["07.03", ["Verified", "C03 C04", "Parent and teacher roles remain separate, and different teachers no longer join into one series."]],
  ["07.07", ["Partial", "C05 C06", "Raw physical measurements and report growth curves remain available, but stored authoritative server-calculated centiles remain pending independent validation and clinical approval."]],
  ["07.17", ["Verified", "C02", "Change statements are generated only across the same instrument, version, scorer, subscale, informant and individual rater, with an explicit non-causality limitation."]],
  ["08.01", ["Verified", "C02", "Review preparation now groups only compatible measurements and retains source identifiers for every factual statement."]],
  ["09.01", ["Verified", "C01 C03 C12", "Report rendering now uses the actual approver, separate compatible score series, elapsed dates, valid ranges and complete medication formulation and schedule details."]],
  ["09.06", ["Verified", "C01 C13", "Approval records now snapshot approver identity, timestamp, report content hash, source hash and renderer version. The release commit pins the renderer and font dependencies."]],
  ["09.16", ["Verified", "F01 F04", "Structured export requires current export consent, is blocked after withdrawal and excludes raw teacher sessions, responses and results from family exports."]],
  ["10.07", ["Verified", "F01 F02 F20", "Purpose-specific consent now controls future export, questionnaire sharing and care-team invitation acceptance at the database boundary with role-specific recording authority."]],
]);

const evidence = "supabase/migrations/20261126003000_phase75b_independent_assurance.sql; supabase/migrations/20261127000100_phase75b_export_manifest_fix.sql; supabase/migrations/20261127000200_phase75b_score_vector_fix.sql; supabase/tests/phase75b_independent_assurance.sql; scripts/test-live-phase75b.mjs; output/phase75b/live-verification.json; docs/reports/PHASE_7_5B_REMEDIATION_REPORT.md";
const audit = [];
for (const row of rows) {
  row["Phase 7.5B classification"] = "Reassessed, prior disposition retained";
  row["Phase 7.5B rationale"] = "Rechecked against the independent assurance findings. No direct contradiction was identified for this row, and the prior evidence and release gates remain applicable.";
  const impact = impacted.get(row.ID);
  if (impact) {
    const [status, findings, rationale] = impact;
    const prior = row["Reconciled status"];
    row["Reconciled status"] = status;
    row["Repository evidence"] = `${row["Repository evidence"]}; ${evidence}`;
    row["Reconciled on"] = "2026-11-27";
    row["Code baseline commit"] = "phase-7.5b";
    row["Phase 7.5B classification"] = `Independent finding impact: ${findings}`;
    row["Phase 7.5B rationale"] = rationale;
    audit.push({ ID:row.ID, Domain:row.Domain, Feature:row.Feature, "Prior status":prior, "Phase 7.5B status":status, "Independent findings":findings, Rationale:rationale, Evidence:evidence });
  }
}

const reverted = new Map([
  ["11.06", "The canonical disposition is Adapt and the acceptance boundary requires concise teacher monitoring without a comprehensive diagnostic school form. Exclusion requires product owner approval, so the Phase 7.5 exclusion is reversed."],
  ["11.10", "The canonical disposition is Adapt and calls for a living summary instead of a diagnostic assessment report. Exclusion requires product owner approval, so the Phase 7.5 exclusion is reversed."],
  ["11.15", "The canonical disposition is Adapt and calls for scoped links and reports with future HealthLink work, not a broad messaging platform. Exclusion requires product owner approval, so the Phase 7.5 exclusion is reversed."],
]);
for (const row of rows) {
  const rationale = reverted.get(row.ID);
  if (!rationale) continue;
  const prior = row["Reconciled status"];
  row["Reconciled status"] = "Not started";
  row["Reconciled on"] = "2026-11-27";
  row["Code baseline commit"] = "phase-7.5b";
  row["Phase 7.5B classification"] = "Unapproved exclusion reversed";
  row["Phase 7.5B rationale"] = rationale;
  audit.push({ ID:row.ID, Domain:row.Domain, Feature:row.Feature, "Prior status":prior, "Phase 7.5B status":"Not started", "Independent findings":"B01-B07", Rationale:rationale, Evidence:"references/strategy/v2.1/FEATURE_REGISTER.csv; docs/reports/PHASE_7_5B_REMEDIATION_REPORT.md" });
}

writeFileSync(registerPath, toCsv(rows), "utf8");
writeFileSync("docs/reports/PHASE_7_5B_BENCHMARK_RECONCILIATION.csv", toCsv(audit), "utf8");
const counts = Object.groupBy(rows, (row) => row["Reconciled status"]);
console.log(JSON.stringify({ rows:rows.length, explicitlyImpacted:impacted.size, revertedExclusions:reverted.size, statuses:Object.fromEntries(Object.entries(counts).map(([key, values]) => [key, values.length])) }, null, 2));

function parseCsv(text) { const records=[]; let row=[]; let field=""; let quoted=false; for(let i=0;i<text.length;i+=1){const char=text[i];if(quoted&&char==='"'&&text[i+1]==='"'){field+='"';i+=1;}else if(char==='"')quoted=!quoted;else if(char===','&&!quoted){row.push(field);field="";}else if((char==='\n'||char==='\r')&&!quoted){if(char==='\r'&&text[i+1]==='\n')i+=1;row.push(field);if(row.some(Boolean))records.push(row);row=[];field="";}else field+=char;} if(field||row.length){row.push(field);records.push(row);} const [headers,...values]=records; return values.map((items)=>Object.fromEntries(headers.map((header,index)=>[header.replace(/^\uFEFF/,""),items[index]??""]))); }
function toCsv(records) { const headers=[...new Set(records.flatMap((record)=>Object.keys(record)))]; const quote=(value)=>{const text=String(value??"");return /[",\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;}; return [headers.map(quote).join(','),...records.map((record)=>headers.map((header)=>quote(record[header])).join(','))].join('\n')+'\n'; }
