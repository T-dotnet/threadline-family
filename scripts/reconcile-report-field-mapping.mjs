import { readFileSync, writeFileSync } from "node:fs";

const source = "references/design/reporting-v1.0/field_mapping.source.csv";
const destination = "docs/reports/PHASE_5_2_FIELD_MAPPING_RECONCILIATION.csv";
const rows = parseCsv(readFileSync(source, "utf8"));

const verified = new Set([
  "people.patient.given", "review.report.approved_at", "review.roles.reviewing_clinician", "review.roles.findings_author",
  "review.roles.approver", "review.roles.draft_prepared_by", "<administration>.instrument_form_version", "physical[].bmi + provenance{method,calculated_at}",
  "physical[].centiles{measure:{centile,z,reference_id,version,checksum,calculated_at}}", "review.family_narrative.{origin,edited_by,approved_by}",
  "review.family_narrative.generated[] (stored at approval)", "evidence registry (shared)",
]);
const notStarted = new Set([
  "people.patient.family", "people.patient.record_id", "diagnosis.{text,recorded,by}", "people.gp / copy_to[]", "(derived) tiles[]",
  "review.decisions[].share_family", "review.decisions[].family_text", "review.decisions[].medication.{name,formulation,dose,frequency,start,previous_dose,change}",
  "review.actions[].share_family", "physical[].{planned[],plan_basis}", "adherence[].{period_from,period_to,text}",
  "goals[].log.{label,unit,source,points[[week,value]],gap_note}", "review.family_clinician_note", "school_holidays[].{from,to,label}",
]);

const output = rows.map((row) => {
  const path = row.snapshot_field_path;
  const status = verified.has(path) ? "verified" : notStarted.has(path) ? "not_started" : "partial";
  return {
    ...row,
    reconciliation_status: status,
    actual_monitor_source: monitorSource(path),
    disposition: status === "verified" ? "retain_and_regression_test" : status === "partial" ? "preserve_current_data_and_close_structured_gap_in_authorised_scope" : "defer_until_product_and_clinical_governance_approval",
    phase_5_3_note: status === "verified" ? "Implemented against persisted Monitor records." : status === "partial" ? "Current report remains truthful but does not claim the complete handover structure." : "Not invented solely to mirror the handover fixture.",
  };
});

writeFileSync(destination, toCsv(output), "utf8");
console.log(`Wrote ${output.length} reconciled report fields to ${destination}`);

function monitorSource(path) {
  if (/people\.patient|age_at_review/.test(path)) return "patients and report snapshot patient projection";
  if (/review\.roles|people\.clinician/.test(path)) return "review_reports reviewer_id, author_id and approved_by";
  if (/report\.|snapshot/.test(path)) return "review_reports immutable version, status, source_snapshot and generation_provenance";
  if (/decisions|clinical_findings|actions|next_review|family_narrative/.test(path)) return "review_sections plus audience-specific review_reports.content";
  if (/requests/.test(path)) return "measurement_requests";
  if (/swan|wfirs|rcads|cgi|administration/.test(path)) return "measurement_sessions and measurement_results";
  if (/tolerability/.test(path)) return "tolerability_observations";
  if (/physical/.test(path)) return "physical_health_measurements and calculation_provenance";
  if (/treatment|adherence|nonpharm/.test(path)) return "medication_events and intervention_events";
  if (/goals/.test(path)) return "personalised_goals and goal_progress";
  if (/qualitative/.test(path)) return "strength_reflections and everyday_observations";
  if (/evidence|protocol/.test(path)) return "review_configurations and immutable evidence_snapshot";
  return "not currently represented as a dedicated persisted field";
}

function parseCsv(text) {
  const records = []; let row = []; let field = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted && char === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(field); field = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) { if (char === "\r" && text[index + 1] === "\n") index += 1; row.push(field); if (row.some(Boolean)) records.push(row); row = []; field = ""; }
    else field += char;
  }
  if (field || row.length) { row.push(field); records.push(row); }
  const [headers, ...values] = records;
  return values.map((items) => Object.fromEntries(headers.map((header, index) => [header, items[index] ?? ""])));
}

function toCsv(records) {
  const headers = Object.keys(records[0]);
  const quote = (value) => { const text = String(value ?? ""); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
  return [headers.map(quote).join(","), ...records.map((record) => headers.map((header) => quote(record[header])).join(","))].join("\n") + "\n";
}
