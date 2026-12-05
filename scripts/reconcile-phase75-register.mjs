import { readFileSync, writeFileSync } from "node:fs";

const registerPath = "docs/strategy/FEATURE_RECONCILIATION.csv";
const rows = parseCsv(readFileSync(registerPath, "utf8"));
if (rows.length !== 269) throw new Error(`Expected 269 requirements, found ${rows.length}`);

const open = rows.filter((row) => ["Partial", "Not started"].includes(row["Reconciled status"]));
if (open.length !== 91) throw new Error(`Expected 91 Partial or Not started requirements, found ${open.length}`);

const categoryMap = {
  "Engineering work that can be completed now": "Genuine engineering gap",
  "UX refinement": "Usability deficiency",
  "Clinical or psychometric release dependency": "Clinical approval dependency",
  "Instrument licensing dependency": "Instrument licensing dependency",
  "External integration dependency": "External integration dependency",
  "Deliberately deferred functionality": "Deliberately deferred functionality",
  "Deliberately excluded functionality": "Deliberately excluded functionality",
  "Duplicate or overlapping requirement": "Overlapping acceptance requirement",
  "Engineering foundation implemented": "Incomplete user journey",
  "Governance assessment": "Regulatory or governance dependency",
};
const explicit = {
  "02.04": "Clinical approval dependency", "04.12": "Usability deficiency", "04.17": "Deliberately excluded functionality",
  "05.07": "Clinical approval dependency", "05.08": "Clinical approval dependency", "05.09": "Clinical approval dependency", "05.10": "Clinical approval dependency", "05.11": "Clinical approval dependency", "05.18": "Clinical approval dependency",
  "08.10": "Clinical approval dependency", "09.09": "Clinical approval dependency", "09.14": "External integration dependency", "09.15": "External integration dependency",
  "10.14": "Deliberately deferred functionality", "11.06": "Deliberately excluded functionality", "11.10": "Deliberately excluded functionality", "11.15": "Deliberately excluded functionality",
  "12.03": "Genuine engineering gap", "12.13": "Clinical approval dependency", "13.03": "External integration dependency", "13.04": "External integration dependency",
  "13.08": "Genuine engineering gap", "13.10": "Incomplete user journey", "13.13": "Regulatory or governance dependency", "13.18": "Deliberately deferred functionality",
  "14.01": "Usability deficiency", "14.03": "Incomplete user journey", "14.04": "Usability deficiency", "14.06": "Product owner decision", "15.02": "Usability deficiency",
  "15.09": "External integration dependency", "15.17": "External integration dependency", "15.18": "External integration dependency", "15.19": "External integration dependency",
};
const statusUpdates = new Map([
  ["11.06", "Excluded"], ["11.10", "Excluded"], ["11.15", "Excluded"],
  ["13.10", "Partial"], ["14.01", "Partial"], ["14.04", "Partial"], ["15.02", "Partial"], ["14.06", "Decision required"],
]);
const explanations = {
  "11.06": "A full school assessment report belongs to diagnostic or comprehensive assessment services, not focused measurement-based care. The exclusion is explicit and prevents scope inflation.",
  "11.10": "A diagnostic background summary is outside Monitor's intended purpose. Monitor preserves relevant longitudinal context without presenting a diagnostic assessment.",
  "11.15": "Expanded school and primary-care correspondence beyond governed report sharing and synthetic secure messaging would broaden Monitor into a general communications platform.",
  "13.10": "A private health endpoint, deployment verification and incident checks exist, but no independent uptime monitor, alert routing or named responder is provisioned. The journey is therefore Partial.",
  "14.01": "A repeatable review-preparation timing protocol and task starting state are supplied for independent evaluation. No independent participant timing result is claimed.",
  "14.04": "The independent evaluation pack defines role-specific tasks, starting states and evidence capture, but representative-user usability results remain outstanding.",
  "14.06": "The default screens remain restrained and progressive, but the owner must decide whether the requirement is an exact navigation count or a maximum navigation budget.",
  "15.02": "The evaluation pack now defines burden and task-efficiency measures. A defensible baseline requires independent observation and remains Partial.",
};
const defaultRationale = {
  "Genuine engineering gap": "A bounded engineering or operational control remains achievable without changing product scope. Phase 7.5 completed available controls and records any owner, supplier or isolated-environment dependency that remains.",
  "Incomplete user journey": "The internal foundation exists, but an end-to-end operational or independently observed journey is not complete.",
  "Usability deficiency": "The core workflow exists, but independent accessibility, usability or burden evidence remains necessary.",
  "Clinical approval dependency": "Completion requires an appointed clinical owner, approved protocol, clinical safety review or authoritative psychometric methodology. Engineering must not infer this decision.",
  "Regulatory or governance dependency": "Completion requires accountable governance, specialist review or an approved operating model beyond the authority of engineering.",
  "Instrument licensing dependency": "Authoritative content, scoring and reproduction rights remain unresolved. Metadata may be shown, but restricted questionnaire content is not released.",
  "External integration dependency": "Completion depends on an authorised partner interface, agreement, sandbox, directory, compliance process or production approval. Monitor remains standalone.",
  "Deliberately deferred functionality": "The capability remains transparently sequenced after the frozen demonstrator and is not required for the authorised evaluation boundary.",
  "Deliberately excluded functionality": "The capability would broaden Monitor beyond focused measurement-based care or duplicate another product category, so it remains excluded.",
  "Overlapping acceptance requirement": "The acceptance intent overlaps another preserved requirement and is evaluated through shared evidence without deleting the canonical row.",
  "Product owner decision": "A product-definition decision is required before engineering can apply an objective acceptance test.",
};

const audit = [];
for (const row of open) {
  const category = explicit[row.ID] ?? categoryMap[row["Phase 7.2 classification"]];
  if (!category) throw new Error(`No Phase 7.5 category for ${row.ID} ${row.Feature}`);
  const prior = row["Reconciled status"];
  const next = statusUpdates.get(row.ID) ?? prior;
  const explanation = explanations[row.ID] ?? `${defaultRationale[category]} Remaining dependency: ${row["Outstanding dependency"] || "documented release evidence or approval"}`;
  row["Phase 7.5 classification"] = category;
  row["Phase 7.5 rationale"] = explanation;
  if (next !== prior) {
    row["Reconciled status"] = next;
    row["Repository evidence"] = `${row["Repository evidence"]}; docs/reports/PHASE_7_5_FUNCTIONAL_COMPLETENESS.md; docs/evaluation/PHASE_7_5_INDEPENDENT_EVALUATION_GUIDE.md`;
    row["Reconciled on"] = "2026-11-26";
    row["Code baseline commit"] = "phase-7.5";
  }
  audit.push({ ID: row.ID, Domain: row.Domain, Feature: row.Feature, "Starting status": prior, "Phase 7.5 classification": category, "Updated status": next, "Row-level explanation": explanation, "Outstanding dependency": row["Outstanding dependency"] });
}
for (const row of rows.filter((row) => !["Partial", "Not started"].includes(row["Reconciled status"]) && !row["Phase 7.5 classification"])) {
  row["Phase 7.5 classification"] = "Existing disposition retained";
  row["Phase 7.5 rationale"] = "The Phase 7.5 row-level audit was required for the baseline Partial and Not started rows. This existing disposition remains governed by its recorded evidence and release gate.";
}

writeFileSync(registerPath, toCsv(rows), "utf8");
writeFileSync("docs/reports/PHASE_7_5_OUTSTANDING_REQUIREMENTS.csv", toCsv(audit), "utf8");
const counts = Object.groupBy(rows, (row) => row["Reconciled status"]);
console.log(JSON.stringify({ audited: audit.length, statuses: Object.fromEntries(Object.entries(counts).map(([key, values]) => [key, values.length])), categories: Object.fromEntries(Object.entries(Object.groupBy(audit, (row) => row["Phase 7.5 classification"])).map(([key, values]) => [key, values.length])) }, null, 2));

function parseCsv(text) { const records=[]; let row=[]; let field=""; let quoted=false; for(let i=0;i<text.length;i+=1){const char=text[i];if(quoted&&char==='"'&&text[i+1]==='"'){field+='"';i+=1;}else if(char==='"')quoted=!quoted;else if(char===','&&!quoted){row.push(field);field="";}else if((char==='\n'||char==='\r')&&!quoted){if(char==='\r'&&text[i+1]==='\n')i+=1;row.push(field);if(row.some(Boolean))records.push(row);row=[];field="";}else field+=char;} if(field||row.length){row.push(field);records.push(row);} const [headers,...values]=records; return values.map((items)=>Object.fromEntries(headers.map((header,index)=>[header.replace(/^\uFEFF/,""),items[index]??""]))); }
function toCsv(records) { const headers=[...new Set(records.flatMap((record)=>Object.keys(record)))]; const quote=(value)=>{const text=String(value??"");return /[",\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;}; return [headers.map(quote).join(','),...records.map((record)=>headers.map((header)=>quote(record[header])).join(','))].join('\n')+'\n'; }
