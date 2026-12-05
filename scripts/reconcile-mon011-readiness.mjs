import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const source = resolve(root, "docs/reports/mon010/MON_010_UPDATED_269_REQUIREMENT_BENCHMARK.csv");
const reportDir = resolve(root, "docs/reports/mon011");

function parseCsv(text) {
  const records = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n") { row.push(field.replace(/\r$/, "")); records.push(row); row = []; field = ""; }
    else field += char;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); records.push(row); }
  const [headers, ...body] = records;
  return body.filter((values) => values.some(Boolean)).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

function cell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function csv(rows, headers) {
  return `${headers.map(cell).join(",")}\n${rows.map((row) => headers.map((header) => cell(row[header])).join(",")).join("\n")}\n`;
}

const resolution = {
  "01.06": ["Hosted verification outstanding", "Existing genuine hosted 32-check SNAP-5 to Monitor acceptance was reconciled against the exact direct-entry acceptance boundary.", "Verified", "Retain authorised response-only import, consent, patient matching, provenance and instrument identity. SNAP-5 scoring remains a separate gate.", "Re-run the 32 checks after any final-candidate integration; confirm no SWAN equivalence or derived SNAP-5 score.", "No", "Oli and Codex", "Neither", "Goal D3B hosted acceptance; docs/governance/SNAP5_READINESS_MANIFEST.json"],
  "03.05": ["Clinical decision or approval required", "Youth informant infrastructure and governed RCADS-25 Youth participation now demonstrate the participation pattern; SNAP-5 adolescent self-report remains response-only.", "Partial", "Obtain the authoritative youth ADHD instrument, scoring, age range, permission, assent and safeguarding approval.", "Dave and Jim review the working youth journey and answer the six SNAP-5 methodology questions in the MON-010 paper.", "Conditional after decision", "Dave Coghill, Jim Swanson and Oli", "Neither for evaluation; production feature only", "MON_010_CLINICAL_DESIGN_DECISIONS_FOR_DAVE.md; MON_010_SNAP5_DEPENDENCY_STATEMENT.md"],
  "03.06": ["Clinical decision or approval required", "The engine supports versioned totals, but no custom ADHD aggregate was introduced.", "Partial", "Authoritative instrument methodology must explicitly define the total, item membership, missingness and interpretation.", "Jim and Dave confirm whether SNAP-5 defines a total and provide the signed methodology.", "Conditional after decision", "Jim Swanson and Dave Coghill", "Neither for evaluation; production feature only", "MON_010_SNAP5_DEPENDENCY_STATEMENT.md; D-273"],
  "03.09": ["Candidate for formal deferral, subject to approval", "Factual observations remain available and no oppositional score was invented.", "Partial", "Select and license an authoritative instrument with approved scoring, or formally decide the standardised domain is unnecessary for the intended evaluation.", "Clinical experts assess whether the current factual observation pathway is sufficient.", "Conditional after decision", "Clinical experts, then Oli", "Neither", "MON_010_CLINICAL_DESIGN_DECISIONS_FOR_DAVE.md"],
  "03.11": ["Candidate for formal deferral, subject to approval", "The working 7-day and 14-day sleep diary remains available with explicit factual observations.", "Partial", "Select a validated form, obtain permission and approve scoring, or formally accept the diary as sufficient for the current product boundary.", "Clinical experts compare the working diary with the need for a validated measure.", "Conditional after decision", "Clinical experts, then Oli", "Neither", "src/domain/sleep.ts; MON_010_CLINICAL_DESIGN_DECISIONS_FOR_DAVE.md"],
  "03.12": ["Engineering work outstanding", "MON-010 completed Youth and Caregiver planning, completion, autosave, missingness, raw and T-scores, norms, trajectories, review, report facts, provenance, audit and synthetic histories. All local end-to-end and cumulative checks passed.", "Verified", "Preserve the authorised restricted-content boundary and rerun hosted acceptance after final-candidate deployment.", "Ken executes the hosted RCADS-25 cases in the final candidate; clinical experts assess relevance and presentation rather than technical correctness.", "No current code gap", "Codex, then Ken", "No", "MON_010_RCADS25_IMPLEMENTATION_AND_VERIFICATION.md; output/mon010/rcads25-end-to-end.json"],
  "03.13": ["Candidate for formal deferral, subject to approval", "The governed catalogue prevents unlicensed activation.", "Partial", "Obtain Youthinmind electronic rights, authoritative definition and scoring, or formally defer SDQ after expert review of domain coverage.", "Experts decide whether RCADS-25, WFIRS-P and existing observations leave a material domain gap.", "Conditional after decision", "Oli and clinical experts", "Neither", "MON_010_INSTRUMENT_REGISTER.md"],
  "03.15": ["Candidate for formal deferral, subject to approval", "Structured tolerability symptoms, impact, source, dates and treatment context are implemented without causality claims.", "Partial", "Select a validated instrument with rights and scoring, or formally retain structured factual tolerability for this product boundary.", "Clinical experts review the working tolerability history and decide whether a scale adds value.", "Conditional after decision", "Clinical experts, then Oli", "Neither", "src/app/LongitudinalPanels.tsx; MON_010_CLINICAL_DESIGN_DECISIONS_FOR_DAVE.md"],
  "04.05": ["Hosted verification outstanding", "The synthetic-only Youth path now enforces guardian authority, consent reference, assent, current notice, sharing acknowledgement, expiry, one-use token and family RLS exclusion.", "Partial", "Complete hosted authenticated acceptance and clinical review of age-appropriate wording, confidentiality and response policy.", "Ken executes Y-01 to Y-12 in the final candidate; clinical experts review the exact Youth experience.", "No current code gap", "Ken and clinical safety owner", "Blocks full Youth evaluation only", "output/mon010/rcads25-end-to-end.json; MON_010_RCADS25_IMPLEMENTATION_AND_VERIFICATION.md"],
  "05.18": ["Founder or operational decision required", "Governed Healthdirect ADHD and medicines links and audited family review records already exist.", "Partial", "Founder and clinical reviewer must decide whether curated links satisfy the requirement or whether Threadline-authored sheets are required.", "Oli reviews option A, curated authoritative links, against option B, governed Threadline-authored sheets, and records the decision.", "Only if option B", "Oli with clinical reviewer", "Neither", "supabase/migrations/20261127001200_goal_b_family_clinician_experience.sql; D-226"],
  "06.09": ["Candidate for formal deferral, subject to approval", "Raw BP values, context and longitudinal charts remain available; unsupported centiles are withheld.", "Partial", "Approve a rights-cleared paediatric method, required age, height and sex inputs and validation vectors, or formally defer centiles.", "Clinical experts assess whether raw BP trends meet the expert-evaluation purpose.", "Conditional after decision", "Clinical experts, then Oli", "Neither", "src/app/LongitudinalPanels.tsx; MON_010_CLINICAL_DESIGN_DECISIONS_FOR_DAVE.md"],
  "06.11": ["Clinical decision or approval required", "Neutral physical trends and data-quality checks are implemented; no clinical alert is generated.", "Decision required", "Clinical safety and regulatory owners must decide whether flags are needed and approve thresholds, wording, exceptions and escalation.", "Dave and Tajanka review three options: neutral display, governed reference context, or approved alerts. Recommended current position is neutral display.", "Conditional after approval", "Clinical safety owner and Tajanka", "No for evaluation; yes for any approved alert feature", "MON_010_CLINICAL_DESIGN_DECISIONS_FOR_DAVE.md; regulatory assessment"],
  "07.04": ["Candidate for formal deferral, subject to approval", "Charts keep incompatible instruments separate and present factual scores without generic cutoffs.", "Partial", "Approve instrument-specific versioned reference lines or formally retain neutral factual charts.", "Clinical experts review raw and T-score trajectories and decide whether a line improves interpretation without overstating meaning.", "Conditional after decision", "Clinical experts", "Neither", "src/domain/longitudinal.ts; MON_010_CLINICAL_DESIGN_DECISIONS_FOR_DAVE.md"],
  "07.12": ["Engineering work outstanding", "MON-010 completed factual RCADS-25 Youth and Caregiver mood and anxiety histories with separate raw and T-scores, norm provenance, review facts and report inputs. Verification passed.", "Verified", "Rerun authenticated hosted acceptance in the final candidate and retain the no-automated-interpretation boundary.", "Ken verifies separate informants and report presentation after deployment; clinical experts assess meaning and utility.", "No current code gap", "Codex, then Ken", "No", "src/domain/longitudinal.ts; src/domain/review.ts; output/mon010/rcads25-end-to-end.json"],
  "10.11": ["External dependency or integration approval", "Technical privacy controls, consent, synthetic boundaries and the reviewer-ready Ammar pack are complete.", "Partial", "A qualified privacy reviewer must complete the production PIA against the final entity, jurisdiction, suppliers, retention and incident model.", "Ammar records findings, remediation, residual risk and sign-off before real-patient processing.", "No current code gap", "Ammar and Oli", "Production only", "MON_008_AMMAR_ASSURANCE_PACK.md; docs/governance/PRIVACY_CHILD_RESEARCH_AND_AI_ASSESSMENT.md"],
  "10.12": ["External dependency or integration approval", "Sydney database storage and known processing locations are documented without claiming end-to-end Australian residency.", "Partial", "Confirm supplier processing, logs, backups, support access and cross-border positions for the final service configuration.", "Ammar reviews the data-flow and subprocessor matrix and approves the production residency statement.", "No current code gap", "Ammar", "Production only", "docs/security/DATA_RESIDENCY.md; MON_008_AMMAR_ASSURANCE_PACK.md"],
  "10.13": ["Independent QA outstanding", "Automated accessibility, keyboard, responsive, 320 px reflow and 200 percent zoom checks exist.", "Partial", "Complete genuine screen-reader, representative-user and independent WCAG review, then remediate and retest material defects.", "Ken executes the technical accessibility subset; an accessibility specialist performs manual assistive-technology review.", "Only for defects found", "Ken and accessibility specialist", "No for initial expert evaluation; production only", "docs/accessibility/GOAL_D_ACCESSIBILITY_REPORT.md; MON_004 evidence"],
  "10.14": ["Founder or operational decision required", "Reviewer accounts, walkthroughs and evaluation material provide training for the synthetic phase.", "Partial", "Approve the production training owner, competency expectations, rollout cohort, support and evidence of completion.", "Oli confirms the Expert Evaluation Pack is sufficient for evaluation and commissions production training before a real-patient pilot.", "No current code gap", "Oli and future clinical owner", "Production only", "Expert Evaluation Pack; MON_004_KEN_INDEPENDENT_QA_ASSIGNMENT.md"],
  "12.11": ["External dependency or integration approval", "Eight SMS templates, consent, allowlist, audit and five-per-day limits are implemented; synthetic delivery remains demonstrable.", "Partial", "SMTP2GO must approve THREADLINE under request 422004, then one separately authorised recipient must confirm receipt.", "After provider approval, Oli authorises one restricted test and records provider acceptance and recipient receipt.", "No current code gap", "SMTP2GO and Oli", "No for expert evaluation; production messaging only", "MON_008_SMS_READINESS_PLAN.md; support request 422004"],
  "13.09": ["Founder or operational decision required", "Runbooks, forward containment and a local logical recovery rehearsal exist. The owner approved evaluation RPO 24 hours and RTO one business day.", "Partial", "Conduct a genuine incident tabletop with named participants and, before production, a managed Auth, database and Storage restoration in a safe target.", "Oli schedules the tabletop using the prepared scenario and records decisions, timing and actions.", "No current code gap", "Oli with appointed assurance owners", "No for initial expert evaluation; production only", "MON_008_BACKUP_RECOVERY_REPORT.md; docs/operations/CONTINUITY_AND_INCIDENT_RUNBOOK.md"],
  "13.10": ["Hosted verification outstanding", "Dependency-aware health monitoring is active at five-minute intervals and reports healthy synthetic dependencies.", "Partial", "Observe one controlled alert and recovery notification without disrupting the evaluation candidate.", "After the current review window, Codex or Oli uses the approved non-disruptive monitor test and records both notifications.", "No current code gap", "Oli or Codex", "No for evaluation; production readiness", "MON_008_UPTIME_MONITORING_EVIDENCE.md"],
  "13.11": ["Independent QA outstanding", "Threat model, dependency scans, RLS tests, privilege tests and supplier evidence exist.", "Partial", "Complete independent security and supplier assurance and record remediation and risk acceptance.", "Ammar reviews the assurance pack, performs or commissions testing and signs the residual-risk register.", "Only for defects found", "Ammar", "Production only", "docs/security/GOAL_D_SECURITY_ASSURANCE.md; MON_008_AMMAR_ASSURANCE_PACK.md"],
  "13.12": ["External dependency or integration approval", "A function-by-function Australian regulatory assessment and intended-purpose boundary exist.", "Partial", "Tajanka must determine qualification, classification and obligations against the final intended purpose.", "Tajanka reviews the concise pack, records the preferred and alternative pathway and specifies any required remediation.", "Conditional after determination", "Tajanka and Oli", "Production only", "MON_008_TAJANKA_REGULATORY_PACK.md; supplementary regulatory assessment"],
  "13.13": ["Clinical decision or approval required", "The clinical safety case, hazard material and owner pack exist, but no person is appointed.", "Not started", "Appoint an accountable clinical safety owner with authority, responsibilities, hazard review, incident role and stop-release power.", "Oli appoints the owner in writing; the appointee accepts the role and reviews the current safety case.", "No current code gap", "Oli", "No for synthetic expert evaluation; essential before real-patient use", "docs/governance/CLINICAL_SAFETY_CASE.md; MON_008_CLINICAL_SAFETY_OWNER_PACK.md"],
  "13.16": ["Founder or operational decision required", "Oliver is the private-evaluation support and incident owner; support@threadline.com.au is monitored and runbooks exist.", "Partial", "Approve support hours, response targets, cover arrangements and escalation contacts for the intended release phase.", "Oli records the private-evaluation service window now and the commercial service model before release.", "No current code gap", "Oli", "No for current bounded evaluation; production only", "docs/operations/EXPERT_EVALUATION_SUPPORT_AND_INCIDENT_RUNBOOK.md"],
  "14.01": ["Independent QA outstanding", "Review preparation is implemented and technically exercised.", "Partial", "Collect timed same-task evidence from representative clinicians and report median, distribution, errors and assistance without making superiority claims.", "Ken administers the timed task to nominated clinicians using synthetic cases.", "Only for defects found", "Ken and Oli", "No for starting evaluation; evidence is collected during evaluation", "MON_004 evidence; Clinical Expert Evaluation Protocol"],
  "14.04": ["Independent QA outstanding", "The redesigned task flows have automated and hosted technical evidence.", "Partial", "Representative clinicians and family participants must complete the task benchmark with success, time, errors, assistance and qualitative feedback.", "Ken executes the formal usability protocol and logs every material finding.", "Only for defects found", "Ken and Oli", "No for starting evaluation; evidence is collected during evaluation", "MON_004 evidence; Founder and QA packages"],
  "15.02": ["Independent QA outstanding", "The simplicity framework and technical task paths are documented.", "Partial", "Establish representative efficiency and burden baselines with actual participants and transparent limitations.", "Ken captures task time, completion, errors, assistance and perceived burden during evaluation.", "Only for defects found", "Ken and Oli", "No for starting evaluation; evidence is collected during evaluation", "Product Simplicity Audit Framework; Clinical Expert Evaluation Protocol"],
  "15.05": ["Hosted verification outstanding", "The voluntary opt-in SNAP-5 progression, standalone alternatives, consent and approved-data transfer passed genuine isolated hosted acceptance.", "Verified", "Preserve the voluntary boundary and rerun integration regression after any final-candidate connection change.", "Jesse and Ken confirm no forced conversion, no premium gate and no unsupported data transfer in the eventual approved connection.", "No current Monitor code gap", "Oli, Jesse and Ken", "No", "FINAL_SOFTWARE_COMPLETION_REPORT.md; Goal D3B acceptance; NAVIGATOR_HOSTED_INTEGRATION_ACCEPTANCE.md"],
  "15.09": ["External dependency or integration approval", "Instrument identity, provenance, standalone access and fail-closed scoring are implemented.", "Partial", "Obtain authoritative SNAP-5 scientific, branding, consortium and commercial rights and record permitted API and use boundaries.", "Oli, Jim and any consortium authority approve the rights schedule and independence statement.", "No current Monitor code gap", "Oli and Jim Swanson", "No for response-only evaluation; required for broader SNAP-5 activation", "MON_010_SNAP5_DEPENDENCY_STATEMENT.md; D-273"],
  "15.19": ["External dependency or integration approval", "Isolated SNAP-5 and Navigator integrations have hosted evidence and remain separated from primary Monitor.", "Partial", "Jesse must resolve J-01 to J-08 and approve PR 659 boundaries; product owner must separately approve primary connection after security and privacy review.", "Jesse executes the Technical Integration Acceptance Package and records each approval or rejection.", "Only for defects found", "Jesse and Oli", "No for standalone expert evaluation; required for primary connected evaluation", "JESSE_FINAL_TECHNICAL_HANDOVER.md; NAVIGATOR_HOSTED_INTEGRATION_ACCEPTANCE.md"]
};

const rows = parseCsv(await readFile(source, "utf8"));
if (rows.length !== 269) throw new Error(`Expected 269 rows, found ${rows.length}`);
const unresolved = rows.filter((row) => ["Partial", "Not started", "Decision required"].includes(row.reconciled_status));
if (unresolved.length !== 31) throw new Error(`Expected 31 unresolved rows, found ${unresolved.length}`);
for (const row of unresolved) if (!resolution[row.requirement_id]) throw new Error(`Missing resolution for ${row.requirement_id}`);

const matrix = unresolved.map((row) => {
  const [category, workCompleted, newStatus, conditions, task, engineering, owner, blocks, evidence] = resolution[row.requirement_id];
  return {
    requirement_id: row.requirement_id,
    requirement: row.requirement,
    previous_status: row.reconciled_status,
    primary_category: category,
    current_implementation: row.implementation_status,
    work_completed_in_mon011: workCompleted,
    new_status: newStatus,
    supporting_evidence: `${row.supporting_evidence}; ${evidence}`,
    precise_verified_conditions: conditions,
    remaining_action: newStatus === "Verified" ? "Revalidate after any final-candidate change." : task,
    additional_engineering_required: engineering,
    verification_or_acceptance_task: task,
    responsible_person: owner,
    dependencies: row.dependencies,
    blocks: blocks,
    acceptance_criteria: row.acceptance_boundary
  };
});

const upgrades = new Set(matrix.filter((row) => row.new_status === "Verified").map((row) => row.requirement_id));
for (const row of rows) {
  if (!upgrades.has(row.requirement_id)) continue;
  const item = matrix.find((entry) => entry.requirement_id === row.requirement_id);
  row.reconciled_status = "Verified";
  row.status_change_from_v1_3 = `${item.previous_status} to Verified after executed evidence reconciliation`;
  row.verification_status = item.work_completed_in_mon011;
  row.remaining_work = "No remaining work for the canonical acceptance boundary. Revalidate after a final-candidate deployment or material change.";
  row.dependency_category = "None for the verified boundary";
  row.responsible_owner = item.responsible_person;
  row.recommended_next_action = item.remaining_action;
  row.supporting_evidence = item.supporting_evidence;
  row.demonstrator_readiness = "Verified";
  row.reconciled_as_of = "2026-12-01";
}

await mkdir(reportDir, { recursive: true });
const matrixHeaders = Object.keys(matrix[0]);
await writeFile(resolve(reportDir, "MON_011_REMAINING_REQUIREMENTS_RESOLUTION_MATRIX.csv"), csv(matrix, matrixHeaders), "utf8");
const benchmarkHeaders = Object.keys(rows[0]);
await writeFile(resolve(reportDir, "MON_011_UPDATED_269_REQUIREMENT_BENCHMARK.csv"), csv(rows, benchmarkHeaders), "utf8");

const active = rows.filter((row) => ["Partial", "Not started", "Decision required"].includes(row.reconciled_status));
const counts = Object.fromEntries([...new Set(rows.map((row) => row.reconciled_status))].sort().map((status) => [status, rows.filter((row) => row.reconciled_status === status).length]));
const categories = Object.fromEntries([...new Set(matrix.map((row) => row.primary_category))].sort().map((category) => [category, matrix.filter((row) => row.primary_category === category).length]));
const summary = {
  reconciledAsOf: "2026-12-01",
  sourceCommit: "1af25db87a943013448de4308711b6237618cc79",
  rowCount: rows.length,
  previousUnresolved: unresolved.length,
  closedByExecutedEvidence: upgrades.size,
  remainingUnresolved: active.length,
  counts,
  categories,
  upgradedRequirements: [...upgrades]
};
await writeFile(resolve(reportDir, "MON_011_BENCHMARK_SUMMARY.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
console.log(JSON.stringify(summary, null, 2));
