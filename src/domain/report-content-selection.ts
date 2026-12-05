export type ControlledReportType = "clinical_review" | "family_summary" | "primary_care_update" | "discharge_summary" | "school_monitoring_summary";

type JsonRecord = Record<string, any>;

const prohibitedSchoolKeys = new Set([
  "medicationHistory", "tolerability", "physicalHealth", "sleepObservations", "sleepDiary",
  "clinicalInformation", "childContributions", "observations", "evidenceSnapshot",
]);

export function requiredReportFields(reportType: string): string[] {
  if (reportType === "primary_care_update") return ["practice.name", "gp.name", "gp.address", "gpSummary", "clinician.providerNumber"];
  if (reportType === "discharge_summary") return ["transfer.receivingClinician", "transfer.receivingService", "transfer.reason", "transfer.summary", "transfer.date"];
  if (reportType === "school_monitoring_summary") return ["school.schoolName", "school.yearLevel", "school.clinicianNote", "schoolConsent.valid", "schoolConsent.scope"];
  return [];
}

export function validateReportForApproval(reportType: string, content: JsonRecord): string[] {
  const errors: string[] = [];
  for (const path of requiredReportFields(reportType)) {
    const value = getPath(content, path);
    if (path === "schoolConsent.valid" ? value !== true : path === "schoolConsent.scope" ? !array(value).includes("school_progress_summary") : typeof value !== "string" || !value.trim()) errors.push(path);
  }
  if (reportType === "school_monitoring_summary") {
    const scope = array(content.schoolConsent?.scope);
    if (!scope.includes("school_progress_summary")) errors.push("schoolConsent.scope.school_progress_summary");
    if (content.schoolConsent?.revokedAt) errors.push("schoolConsent.current");
    if (content.schoolConsent?.expiresAt && Date.parse(content.schoolConsent.expiresAt) <= Date.now()) errors.push("schoolConsent.current");
  }
  return [...new Set(errors)];
}

export function selectAudienceContent(reportType: string, content: JsonRecord): JsonRecord {
  if (reportType !== "school_monitoring_summary") return content;
  const errors = validateReportForApproval(reportType, content);
  if (errors.length) throw new Error(`School report authorisation is incomplete: ${errors.join(", ")}`);
  const data = record(content.reportData);
  const school = record(content.school);
  const includeSocial = content.schoolConsent?.includeSocialFunctioning === true;
  const goals = array(data.goals).filter((item) => item?.shareSchool === true);
  const strengths = array(data.strengths).filter((item) => item?.shareSchool === true);
  const measurements = array(data.measurements).filter((item) => {
    if (item?.informant !== "teacher") return false;
    const values = record(item.values);
    const allowed: JsonRecord = {};
    for (const [key, value] of Object.entries(values)) {
      if (key === "school_learning" || key === "school_behaviour" || (includeSocial && key === "social_activities")) allowed[key] = value;
    }
    item.values = allowed;
    return Object.keys(allowed).length > 0;
  });
  const selectedData: JsonRecord = { reviewDate: data.reviewDate, nextReviewDate: data.nextReviewDate, measurements, goals, strengths };
  for (const key of prohibitedSchoolKeys) delete selectedData[key];
  return {
    reportData: selectedData,
    school: {
      schoolName: school.schoolName,
      yearLevel: school.yearLevel,
      clinicianNote: school.clinicianNote,
      supports: array(school.supports),
      requests: array(school.requests),
    },
    schoolConsent: {
      valid: true,
      grantedBy: content.schoolConsent.grantedBy,
      grantedAt: content.schoolConsent.grantedAt,
      scope: array(content.schoolConsent.scope),
      includeSocialFunctioning: includeSocial,
    },
    summary: content.summary,
    limitations: array(content.limitations),
  };
}

export function containsSchoolProhibitedContent(value: unknown): boolean {
  const text = JSON.stringify(value).toLowerCase();
  return ["medicationhistory", "tolerability", "physicalhealth", "diagnosis", "dosevalue", "parent symptom", "child symptom"].some((token) => text.includes(token));
}

function getPath(value: JsonRecord, path: string): unknown {
  return path.split(".").reduce<unknown>((current, key) => record(current)[key], value);
}
function record(value: unknown): JsonRecord { return value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {}; }
function array(value: unknown): any[] { return Array.isArray(value) ? value : []; }
