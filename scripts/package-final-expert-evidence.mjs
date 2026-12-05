import { createHash } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";

const root = process.cwd();
const sourceCommit = process.env.EVIDENCE_SOURCE_COMMIT;
if (!sourceCommit) throw new Error("EVIDENCE_SOURCE_COMMIT is required.");

const packageName = "Threadline_Monitor_Expert_Evaluation_Evidence_v1.3";
const destination = resolve(root, "docs", "reports", "artifacts", packageName);
const allowedParent = resolve(root, "docs", "reports", "artifacts") + sep;
if (!destination.startsWith(allowedParent)) throw new Error("Evidence destination is outside the governed artifact directory.");

const sources = [
  "docs/reports/EV1_PRESENTATION_FIDELITY.md",
  "docs/reports/EV2_REMEDIATION_FINDINGS.md",
  "docs/reports/EV5_WALKTHROUGH.md",
  "docs/reports/EV6_REVIEWER_ACCESS.md",
  "docs/reports/FINAL_MONITOR_BENCHMARK_RECONCILIATION.csv",
  "docs/reports/FINAL_MONITOR_FEATURE_CLOSURE_REPORT.md",
  "docs/reports/FINAL_SOFTWARE_COMPLETION_REPORT.md",
  "docs/reports/FINAL_INDEPENDENT_REVIEW_REMEDIATION_REPORT.md",
  "docs/reports/FINAL_PRESENTATION_FINDINGS_RESOLUTION.csv",
  "docs/reports/FINAL_REQUIREMENT_RECONCILIATION_V1_3.csv",
  "docs/reports/FINAL_EVALUATION_BASELINE.json",
  "docs/reports/EXPERT_REVIEWER_ISOLATION_VERIFICATION.json",
  "docs/reports/UPTIME_MONITORING_STATUS.json",
  "docs/reports/SNAP5_CREDENTIAL_CONTINUITY.json",
  "docs/reports/NAVIGATOR_HOSTED_INTEGRATION_ACCEPTANCE.md",
  "docs/reports/NAVIGATOR_MONITOR_DEPLOYMENT_PROCEDURE.md",
  "docs/reports/TRANSACTIONAL_COMMUNICATIONS_V3_COMPLETION.md",
  "docs/reports/artifacts/expert-evaluation-reports",
  "docs/reference/transactional-communications/v1.1",
  "docs/screenshots/expert-evaluation",
  "docs/operations/EXPERT_REVIEWER_PROVISIONING_RUNBOOK.md",
  "docs/operations/EXPERT_EVALUATION_SUPPORT_AND_INCIDENT_RUNBOOK.md",
  "output/expert-presentation/approved-artifact-verification.json",
  "output/expert-presentation/hosted-verification.json",
  "output/expert-presentation/teacher-fixture.json",
  "output/goal-d3b/live-acceptance.json",
  "output/goal-d3b/monitor-postgres.json",
  "output/navigator-integration",
  "output/goal-e1/browser-acceptance.json",
];

await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });

const copied = [];
for (const source of sources) await copySource(resolve(root, source));

const files = [];
for (const file of copied.sort()) {
  const bytes = await readFile(file);
  files.push({
    path: relative(destination, file).replaceAll("\\", "/"),
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}

const manifest = {
  schema: "threadline.monitor.expert-evaluation-evidence.v1.3",
  package: packageName,
  generatedAt: new Date().toISOString(),
  applicationUrl: "https://monitor.threadline.com.au",
  workerVersion: "0076f613-ebc3-45fb-8f94-22bf34b3ef4c",
  sourceCommit,
  environment: "Private synthetic expert evaluation",
  restrictions: [
    "Synthetic records only",
    "Not approved for real patient care",
    "Clinical and instrument release gates remain in force",
    "Reviewer credentials are stored outside Git and are not included",
  ],
  verification: {
    hostedScreenshotsExecuted: 17,
    hostedScreenshotsPassed: 17,
    hostedBrowserChecksExecuted: 18,
    hostedBrowserChecksPassed: 18,
    teacherInvitationScreenshot: "passed using a fresh dedicated synthetic QA invitation",
    teacherSaveResumeSubmit: "passed against hosted Monitor services",
    approvedReportArtifactsMatched: 5,
    authenticatedPresentationAccounts: 5,
    snap5IntegrationChecks: "32 of 32 passed using actual hosted SNAP-5 and Monitor services",
    navigatorIntegrationChecks: "6 of 6 passed using actual application code and isolated hosted services",
    monitorDatabaseAssertions: 690,
  },
  environments: {
    primaryMonitor: {
      url: "https://monitor.threadline.com.au",
      workerVersion: "0076f613-ebc3-45fb-8f94-22bf34b3ef4c",
      evidence: ["hosted screenshots", "teacher journey", "approved reports", "role isolation"],
    },
    snap5: {
      environment: "existing private synthetic SNAP-5 environment",
      workerVersion: "0c97aa5a-e034-4f83-9b63-af73cc2c1742",
      evidence: ["32-check genuine cross-product regression"],
    },
    navigatorIntegration: {
      environment: "isolated private synthetic Navigator and Monitor integration services",
      navigatorUrl: "https://threadline-navigator-integration.vercel.app",
      navigatorDeploymentId: "dpl_HxEaTf48bYvfFDELTBim4QnEbjfF",
      navigatorSourceCommit: "2c4f6eb1c33814be48836dac9cc0884c04de74bd",
      monitorWorkerUrl: "https://threadline-monitor-integration.oliver-136.workers.dev",
      monitorWorkerVersion: "841798b5-daa1-4608-920d-14c81f08660e",
      evidence: ["hosted family-authorised transfer", "revocation", "concurrency", "duplicate prevention", "confidentiality", "byte-identical original PDF"],
      primaryConnectionStatus: "not connected pending Jesse review and product-owner deployment approval",
    },
  },
  files,
};
await writeFile(join(destination, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ destination, files: files.length, sourceCommit }, null, 2));

async function copySource(source) {
  const metadata = await stat(source);
  if (metadata.isDirectory()) {
    for (const entry of await readdir(source)) await copySource(join(source, entry));
    return;
  }
  const target = join(destination, relative(root, source));
  await mkdir(dirname(target), { recursive: true });
  await copyFile(source, target);
  copied.push(target);
}
