import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const password = process.argv[2];
if (!password || password.length < 16) throw new Error("Synthetic test password is required.");

const env = Object.fromEntries(
  readFileSync(resolve(process.cwd(), ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const split = line.indexOf("=");
      return [line.slice(0, split), line.slice(split + 1)];
    }),
);

function client() {
  return createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function login(email) {
  const db = client();
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw error ?? new Error(`Sign-in failed: ${email}`);
  return { db, user: data.user };
}

async function required(promise, label) {
  const { data, error, count } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
  return { data, count };
}

const clinician = await login("clinician.monitor@threadline.com.au");
const family = await login("family.monitor@threadline.com.au");
const admin = await login("admin.monitor@threadline.com.au");

const [datasets, methods, contextualContent, explanations, references, mappings, questions, familyContent, qa, adminPatients, familyQa] = await Promise.all([
  required(admin.db.from("clinical_reference_datasets").select("dataset_key,verification_status,raw_sha256,normalised_sha256", { count: "exact" }).order("dataset_key"), "reference datasets"),
  required(admin.db.from("clinical_reference_methodologies").select("method_key,method_version,selected,technical_status,clinical_status", { count: "exact" }).order("method_key"), "reference methodologies"),
  required(admin.db.from("contextual_content_records").select("content_key,audience,display_mode,review_status,demo_visible,blocked_for_real_use,clinical_activation", { count: "exact" }).order("content_key"), "family and child content"),
  required(admin.db.from("contextual_explanations").select("explanation_key,use_case_id,review_status,demo_visible,is_active,provenance", { count: "exact" }).order("use_case_id"), "contextual explanations"),
  required(admin.db.from("evidence_references").select("id,source_version,provenance", { count: "exact" }), "evidence references"),
  required(admin.db.from("evidence_feature_mappings").select("reference_id,feature_key,relationship_type,status,demo_visible", { count: "exact" }), "evidence mappings"),
  required(admin.db.from("evidence_review_questions").select("id,status,question,provenance").in("id", Array.from({ length: 22 }, (_, index) => `CEQ-${index + 18}`)), "evidence review questions"),
  required(family.db.from("contextual_content_records").select("content_key,audience,demo_visible,clinical_activation", { count: "exact" }), "family content visibility"),
  required(clinician.db.from("patients").select("id,given_name,is_synthetic").eq("given_name", "QA Regression").single(), "QA Regression lookup"),
  required(admin.db.from("patients").select("id").eq("given_name", "QA Regression"), "administrator patient boundary"),
  required(family.db.from("patients").select("id").eq("given_name", "QA Regression"), "family patient boundary"),
]);

const handoverReferenceIds = new Set([
  "hvolby-2015", "hage-2024", "hiscock-2015", "promis-pcori-2018", "owens-cshq-2000",
  "healthmeasures-proxy", "varni-2015", "healthmeasures-scoring", "nice-qs39", "matthijssen-2019",
  "lohr-2021", "jacobson-truax-1991", "blampied-2022", "rch-growth-2013", "ostchega-2011",
  "sung-2008-sleep", "cortese-2013-sleep", "kidwell-2015-sleep", "forrest-2018-promis-sleep",
]);
const sourceReferences = references.data.filter((item) => handoverReferenceIds.has(item.id));
const useCaseExplanations = explanations.data.filter((item) => /^UC-(?:0[1-9]|1[0-9]|2[0-6])$/.test(item.use_case_id ?? ""));
const nhanes = datasets.data.find((item) => item.dataset_key === "nhanes-rpr-2011");
const fleming = datasets.data.find((item) => item.dataset_key === "fleming-2011-hr");
const growth = methods.data.find((item) => item.method_key === "cdc-lms-linear-interp");
const heartRate = methods.data.find((item) => item.method_key === "nhanes-rpr-bracket");
const checks = {
  qaPatientIsSynthetic: qa.data.given_name === "QA Regression" && qa.data.is_synthetic === true,
  readOnlyVerification: true,
  datasetCataloguePresent: datasets.count === 7,
  selectedGrowthMethod: growth?.selected === true && growth?.technical_status === "verified",
  selectedHeartRateMethod: heartRate?.selected === true && heartRate?.technical_status === "verified",
  nhanesVerified: nhanes?.verification_status === "verified" && nhanes?.raw_sha256 === "353b183bdb464c32fa488f638f340cfbf544291b19b9e3d89fc89ea4369ecebe",
  flemingComparatorOnly: fleming?.verification_status === "comparator_only",
  contextualInventory26: useCaseExplanations.length === 26 && new Set(useCaseExplanations.map((item) => item.use_case_id)).size === 26,
  referenceAdditions19: sourceReferences.length === 19,
  familyChildContent14: contextualContent.count === 14 && contextualContent.data.every((item) => item.clinical_activation === "not_activated"),
  reviewQuestions22: questions.data.length === 22,
  ceq32UsesNhanes: questions.data.find((item) => item.id === "CEQ-32")?.question.includes("NHANES") === true,
  familyReadsOnlyDemoContent: familyContent.count === 14 && familyContent.data.every((item) => item.demo_visible === true),
  administratorHasNoQaPatientAccess: adminPatients.data.length === 0,
  unrelatedFamilyHasNoQaPatientAccess: familyQa.data.length === 0,
};

const passed = Object.values(checks).every(Boolean);
const output = {
  schema: "threadline.monitor.goal-d2-1-live-verification.v1",
  generatedAt: new Date().toISOString(),
  syntheticOnly: true,
  readOnly: true,
  writeBoundary: "No live writes performed. Future boundary-condition writes remain restricted to QA Regression.",
  passed,
  checks,
  counts: {
    datasets: datasets.count,
    methodologies: methods.count,
    contextualExplanations: useCaseExplanations.length,
    totalContextualExplanationRows: explanations.count,
    evidenceReferencesFromHandover: sourceReferences.length,
    totalEvidenceMappings: mappings.count,
    familyAndChildContent: contextualContent.count,
    evidenceReviewQuestions18To39: questions.data.length,
  },
  selectedMethods: methods.data.filter((item) => item.selected),
  datasetStatuses: datasets.data.map(({ dataset_key, verification_status }) => ({ datasetKey: dataset_key, verificationStatus: verification_status })),
};

mkdirSync(resolve(process.cwd(), "output/goal-d2-1"), { recursive: true });
writeFileSync(resolve(process.cwd(), "output/goal-d2-1/live-verification.json"), `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify(output, null, 2));
if (!passed) process.exitCode = 1;
