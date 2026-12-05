import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const input = resolve("docs/reports/GOAL_E1_BENCHMARK_RECONCILIATION.csv");
const output = resolve("docs/reports/FINAL_MONITOR_BENCHMARK_RECONCILIATION.csv");
const rows = parseCsv(await readFile(input, "utf8"));

for (const row of rows) {
  row.final_status = row.canonical_status_after;
  row.final_evidence = row.evidence;
  row.final_dependency = row.remaining_dependency;
  row.owner_action = "None at this stage.";

  if (row.requirement_id === "10.18") {
    row.final_status = "Verified";
    row.final_evidence = "https://monitor.threadline.com.au; Cloudflare Worker abd2bca4-6eae-470b-b7a2-bfb1fe6c2a21; docs/screenshots/expert-evaluation/manifest.json; authenticated hosted clinician and family journeys";
    row.final_dependency = "No remaining custom-domain dependency. Existing external DNS management and parent-domain services remain unchanged.";
  }
  if (row.requirement_id === "12.11") {
    row.final_evidence += "; restricted-recipient controls, consent, daily limits and provider configuration retained in the hosted expert environment";
    row.final_dependency = "SMTP2GO Australian SMS routing remains a genuine provider dependency under ticket 421696. Email is operational. SMS is not represented as successfully routed until provider confirmation and a restricted-recipient acceptance test pass.";
  }
  if (row.requirement_id === "10.13") {
    row.final_evidence += "; output/goal-e1/browser-acceptance.json; hosted screenshot audit in docs/screenshots/expert-evaluation/manifest.json";
    row.final_dependency = "Automated browser checks found no serious accessibility violations or horizontal overflow. Formal whole-product accessibility and digital-exclusion validation remains an external assurance activity.";
  }
  if (row.requirement_id === "06.11") row.owner_action = "Obtain clinical safety and regulatory advice before approving any patient-specific abnormal-parameter thresholds or alerts.";
  if (row.requirement_id === "10.15") row.owner_action = "Approve outcome and evaluation claims only after the planned clinical evaluation and specialist review.";
  if (row.requirement_id === "13.13") row.owner_action = "Appoint a qualified clinical safety owner before any real-patient or commercial release.";
}

const headers = [...Object.keys(rows[0]).filter((key) => !["final_status","final_evidence","final_dependency","owner_action"].includes(key)), "final_status", "final_evidence", "final_dependency", "owner_action"];
await writeFile(output, `${headers.map(quote).join(",")}\n${rows.map((row) => headers.map((header) => quote(row[header] ?? "")).join(",")).join("\n")}\n`);

const counts = Object.groupBy(rows, (row) => row.final_status);
console.log(JSON.stringify({ rows: rows.length, counts: Object.fromEntries(Object.entries(counts).map(([key, values]) => [key, values.length])) }, null, 2));

function quote(value) { return `"${String(value).replaceAll('"', '""')}"`; }
function parseCsv(text) {
  const records=[]; let row=[]; let field=""; let quoted=false;
  for(let index=0; index<text.length; index+=1) {
    const character=text[index];
    if(quoted && character==='"' && text[index+1]==='"') { field+='"'; index+=1; }
    else if(character==='"') quoted=!quoted;
    else if(character===',' && !quoted) { row.push(field); field=""; }
    else if((character==='\n' || character==='\r') && !quoted) { if(character==='\r' && text[index+1]==='\n') index+=1; row.push(field); if(row.some(Boolean)) records.push(row); row=[]; field=""; }
    else field+=character;
  }
  if(field || row.length) { row.push(field); records.push(row); }
  const [headers,...values]=records;
  return values.map((items)=>Object.fromEntries(headers.map((header,index)=>[header.replace(/^\uFEFF/,""),items[index]??""])));
}
