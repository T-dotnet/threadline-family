import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createProfessionalReportPdf, REPORT_RENDERER_VERSION } from "../src/domain/professional-report.ts";

const root = process.cwd();
const input = JSON.parse(readFileSync(resolve(root, "output/phase75b/report-render-input.json"), "utf8"));
const logoPng = readFileSync(resolve(root, "public/logo/threadline-logo.png"));
const nativeFetch = globalThis.fetch;
globalThis.fetch = (async (path: string | URL | Request, init?: RequestInit) => typeof path === "string" && path.startsWith("/") ? new Response(readFileSync(resolve(root, "public", path.slice(1)))) : nativeFetch(path, init)) as typeof fetch;
(globalThis as any).Image = class { src = ""; async decode() {} };
(globalThis as any).document = { createElement: (name: string) => { if (name !== "canvas") throw new Error(`Unsupported element ${name}`); return { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }), toBlob: (callback: (value: Blob) => void) => callback(new Blob([logoPng], { type: "image/png" })) }; } };
URL.createObjectURL = () => "blob:threadline-logo";
URL.revokeObjectURL = () => {};

const clinicalInformation = [
  { id: "goal-d2-diagnosis", recordType: "diagnosis_history", status: "confirmed", title: "Existing diagnosis confirmed from synthetic source record", detail: "Recorded by the synthetic clinician. Monitor did not determine the diagnosis.", observedOn: "2026-11-27", setting: "" },
  { id: "goal-d2-school", recordType: "school_performance", status: "reported", title: "School participation observation", detail: "The synthetic review recorded improved task completion during a supported classroom period.", observedOn: "2026-11-27", setting: "school" },
  { id: "goal-d2-review", recordType: "medication_response_review", status: "reviewed", title: "Medication response reviewed", detail: "The synthetic clinician reviewed measurement, physical health, tolerability and sleep records, then entered agreed actions separately.", observedOn: "2026-11-27", setting: "consultation" },
];
const structuredTolerability = [
  { id: "goal-d2-tolerability-1", symptom: "Appetite observation", observationKey: "appetite", responseState: "answered", severity: "mild", impact: "mild", notes: "Reported by the parent in this synthetic record.", informant: "parent", isBaseline: false, observedOn: "2026-11-20", treatmentContext: "Current synthetic treatment period" },
  { id: "goal-d2-tolerability-2", symptom: "Headache observation", observationKey: "headache", responseState: "not_collected", severity: "not_known", impact: "not_known", notes: "No response was collected for this observation date.", informant: "parent", isBaseline: false, observedOn: "2026-11-27", treatmentContext: "Current synthetic treatment period" },
];
const sleepObservations = [
  { id: "goal-d2-sleep-1", observedOn: "2026-11-20", informant: "parent", responseState: "answered", sleepLatencyBand: "31_to_60_minutes", bedtime: "20:30", wakeTime: "07:00", context: "Synthetic parent report of difficulty settling on school nights.", baselineStatus: "provisional_baseline" },
];
const sleepDiary = [
  { id: "goal-d2-diary-1", diaryDate: "2026-11-21", responseState: "answered", bedtime: "20:35", sleepOnsetTime: "21:15", wakeTime: "07:00", informant: "parent" },
  { id: "goal-d2-diary-2", diaryDate: "2026-11-22", responseState: "not_sure", bedtime: null, sleepOnsetTime: null, wakeTime: null, informant: "parent" },
  { id: "goal-d2-diary-3", diaryDate: "2026-11-23", responseState: "answered", bedtime: "20:25", sleepOnsetTime: "20:55", wakeTime: "06:50", informant: "parent" },
];
const childContributions = [
  { id: "goal-d2-child-1", observedOn: "2026-11-27", category: "daily_life", responseValue: { text: "Getting started with homework feels a little easier." }, displayValue: "Getting started with homework feels a little easier." },
];

const sourceClinical = input.reports.find((report: any) => report.audience === "clinician");
const sourceFamily = input.reports.find((report: any) => report.audience === "family");
if (!sourceClinical || !sourceFamily) throw new Error("The synthetic report input must contain clinician and family examples.");

const definitions = [
  { documentType: "clinical_review", title: "Clinical review report", audience: "clinician", filename: "PRIYA_GOAL_D2_CLINICAL_REVIEW_REPORT.pdf" },
  { documentType: "family_summary", title: "Family review summary", audience: "family", filename: "PRIYA_GOAL_D2_FAMILY_REVIEW_SUMMARY.pdf" },
  { documentType: "gp_progress_report", title: "GP Progress Report", audience: "clinician", filename: "PRIYA_GOAL_D2_GP_PROGRESS_REPORT.pdf" },
  { documentType: "discharge_summary", title: "Discharge summary", audience: "clinician", filename: "PRIYA_GOAL_D2_DISCHARGE_SUMMARY.pdf" },
  { documentType: "school_monitoring_summary", title: "School monitoring summary", audience: "clinician", filename: "PRIYA_GOAL_D2_SCHOOL_MONITORING_SUMMARY.pdf" },
];

const destination = resolve(root, "docs/reports/artifacts/goal-d2");
mkdirSync(destination, { recursive: true });
const artifacts = [];
for (const definition of definitions) {
  const source = definition.audience === "family" ? sourceFamily : sourceClinical;
  const report = structuredClone(source);
  report.id = `goal-d2-${definition.documentType}`;
  report.documentType = definition.documentType;
  report.title = definition.title;
  report.audience = definition.audience;
  report.version = 1;
  report.status = "approved";
  report.approvedAt = "2026-11-27T12:00:00.000Z";
  report.approvedBy = "synthetic-goal-d2-approver";
  report.supersedesId = null;
  report.templateKey = `goal_d2_${definition.documentType}`;
  report.templateVersion = 2;
  const reportData = {
    ...report.content.reportData,
    physicalHealth: report.content.reportData.physicalHealth.filter((item: any) => item.weightKg === null || item.weightKg < 60),
    tolerability: structuredTolerability,
    sleepObservations,
    sleepDiary,
    childContributions: definition.audience === "family" ? [] : childContributions,
    clinicalInformation: definition.audience === "family" ? [] : clinicalInformation,
    missingInformation: (report.content.reportData.missingInformation ?? []).filter((item: unknown) => typeof item !== "string" || !item.toLowerCase().includes("child contribution")),
  };
  report.content = {
    ...report.content,
    reportData,
    missingInformation: (report.content.missingInformation ?? []).filter((item: unknown) => typeof item !== "string" || !item.toLowerCase().includes("child contribution")),
    limitations: [
      ...(report.content.limitations ?? []),
      "Goal D2 configurations are provisional, use synthetic data only and are not clinically approved.",
      "This representative approved example was generated locally and was not uploaded or externally delivered.",
    ],
  };
  const bytes = await createProfessionalReportPdf(report, input.patient, input.reviewerName);
  writeFileSync(resolve(destination, definition.filename), bytes);
  artifacts.push({ file: definition.filename, documentType: definition.documentType, audience: definition.audience, status: "approved_representative_example", syntheticOnly: true, uploaded: false, externallyDelivered: false, rendererVersion: REPORT_RENDERER_VERSION, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
}

const manifest = {
  schema: "threadline.monitor.goal-d2-report-examples.v1",
  generatedAt: new Date().toISOString(),
  syntheticOnly: true,
  approvalStatus: "representative_approved_examples_not_persisted_or_delivered",
  source: "Existing synthetic Priya report snapshot with Goal D2 factual records added only for local rendering.",
  artifacts,
};
writeFileSync(resolve(destination, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(artifacts, null, 2));
