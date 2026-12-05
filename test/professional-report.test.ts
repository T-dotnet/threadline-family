import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Patient, ReviewReport } from "../src/domain/model";

const pages: Array<Record<string, ReturnType<typeof vi.fn>>> = [];
const fakeFont = { widthOfTextAtSize: (value: string, size: number) => value.length * size * 0.45 };
const fakePdf = {
  registerFontkit: vi.fn(), setTitle: vi.fn(), setSubject: vi.fn(), setAuthor: vi.fn(), setCreator: vi.fn(), setProducer: vi.fn(), setCreationDate: vi.fn(), setModificationDate: vi.fn(),
  embedFont: vi.fn(async () => fakeFont), embedPng: vi.fn(async () => ({})),
  addPage: vi.fn(() => { const page = { drawImage: vi.fn(), drawText: vi.fn(), drawLine: vi.fn(), drawRectangle: vi.fn(), drawCircle: vi.fn() }; pages.push(page); return page; }),
  getPages: vi.fn(() => pages), save: vi.fn(async () => new Uint8Array([37, 80, 68, 70])),
};

vi.mock("pdf-lib", () => ({
  PDFDocument: { create: vi.fn(async () => fakePdf) },
  rgb: (...values: number[]) => values,
  degrees: (angle: number) => angle,
}));
vi.mock("@pdf-lib/fontkit", () => ({ default: {} }));

const patient: Patient = {
  id: "patient-priya", givenName: "Priya", age: 9, dateOfBirth: "2017-04-18", growthReferenceSex: "female",
  label: "Synthetic patient", mode: "clinician_connected", nextReviewDate: "2027-02-20", createdAt: "2026-11-26T00:00:00.000Z",
};

function report(audience: "clinician" | "family", status: "draft" | "approved" = "approved"): ReviewReport {
  return {
    id: `report-${audience}`, reviewId: "review-1", patientId: patient.id, audience, version: 2, status,
    title: audience === "family" ? "Family summary" : "Clinical review", documentType: audience === "family" ? "family_summary" : "clinical_review", templateKey: audience === "family" ? "family-summary" : "clinical-review", templateVersion: 1, reviewerId: "clinician-1", authorId: "clinician-1",
    approvedBy: status === "approved" ? "clinician-1" : null, approvedAt: status === "approved" ? "2026-11-26T10:00:00.000Z" : null,
    supersedesId: "report-v1", revokedAt: null, revocationReason: "", sharingStatus: audience === "family" ? "shared" : "withheld",
    sharedAt: audience === "family" ? "2026-11-26T11:00:00.000Z" : null, sharedBy: audience === "family" ? "clinician-1" : null,
    sourceSnapshot: {}, generationProvenance: { method: "deterministic" }, evidenceSnapshot: [], createdAt: "2026-11-26T09:00:00.000Z",
    content: audience === "family" ? {
      reportData: { reviewDate: "2026-11-26", nextReviewDate: "2027-02-20" },
      whatWasDiscussed: "Progress and priorities were reviewed.", familyNarrative: "The family described a positive week.",
      progress: ["Morning routines are more predictable."], agreedGoals: ["Continue the agreed routine."],
      treatmentDecisions: "The clinician documented the agreed plan.", actions: "Complete the next measurement.", familyNextSteps: "Return before the next review.",
      limitations: ["This synthetic summary is not suitable for patient care."],
    } : {
      reviewType: "continuing_care", summary: "Synthetic longitudinal review.", missingInformation: ["Teacher follow-up remains outstanding."],
      sections: { findings: { findings: "Observed patterns were reviewed.", decisions: "Clinician-authored decision." }, actions: { actions: "Continue monitoring.", supportStrategies: "Use existing supports.", responsibilities: "Family and clinician." } },
      reportData: {
        reviewDate: "2026-11-26", nextReviewDate: "2027-02-20", roles: { reviewingClinician: { name: "Dr Maya Chen" }, author: { name: "Dr Maya Chen" } },
        measurements: [
          { observedOn: "2026-09-01", informant: "parent", raterKey: "parent-1", raterName: "Synthetic parent", instrumentKey: "swan", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", values: { inattention: 2.2, hyperactivity_impulsivity: 1.8 } },
          { observedOn: "2026-11-01", informant: "parent", raterKey: "parent-1", raterName: "Synthetic parent", instrumentKey: "swan", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", values: { inattention: 1.6, hyperactivity_impulsivity: 1.1 } },
          { observedOn: "2026-09-02", informant: "teacher", raterKey: "teacher-1", raterName: "Synthetic teacher", instrumentKey: "swan", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", values: { inattention: 2.4, hyperactivity_impulsivity: 1.9 } },
          { observedOn: "2026-11-01", informant: "teacher", raterKey: "teacher-1", raterName: "Synthetic teacher", instrumentKey: "swan", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", values: { inattention: 2.1, hyperactivity_impulsivity: 1.4 } },
          { observedOn: "2026-11-01", informant: "clinician", raterKey: "clinician-1", raterName: "Clinician", instrumentKey: "cgi-i", instrumentVersion: "v1", scoringKey: "score", scoringVersion: "1", values: { cgi_i: 3 } },
          { observedOn: "2026-11-15", informant: "child", raterKey: "child-1", raterName: "Synthetic child", instrumentKey: "wellbeing", instrumentVersion: "v1", scoringKey: "total", scoringVersion: "1", values: { total: 4 } },
        ],
        medicationHistory: [{ occurredOn: "2026-08-01", medicationName: "Synthetic treatment record", eventType: "started", doseValue: null, doseUnit: "" }],
        interventionHistory: [{ occurredOn: "2026-08-02", title: "Synthetic support", detail: "Context only." }],
        tolerability: [{ observedOn: "2026-11-01", informant: "parent", symptom: "Appetite change", severity: "mild", isBaseline: false }],
        sleepObservations: [{ observedOn: "2026-11-02", informant: "parent", responseState: "answered", sleepLatencyBand: "31_to_60_minutes", context: "Synthetic sleep context", baselineStatus: "provisional_baseline" }],
        sleepDiary: [{ diaryDate: "2026-11-03", responseState: "not_sure" }],
        childContributions: [{ observedOn: "2026-11-04", category: "daily_life", displayValue: "Homework felt easier." }],
        physicalHealth: [
          { observedOn: "2026-08-01", ageMonths: 110, heightCm: 134, weightKg: 31, bmi: 17.3, systolicBp: 102, diastolicBp: 65, heartRate: 82 },
          { observedOn: "2026-11-01", ageMonths: 113, heightCm: 136, weightKg: 32, bmi: 17.3, systolicBp: 104, diastolicBp: 66, heartRate: 80 },
        ],
        goals: [{ title: "Morning routine", description: "Prepare independently", status: "active" }],
        strengths: [{ reflection: "Creative problem solving." }], observations: [{ observation: "Transitions were smoother." }],
      },
      evidenceSnapshot: [{ fullCitation: "Synthetic authoritative reference.", sourceVersion: "v1", reviewStatus: "reviewed", reviewedOn: "2026-11-20" }],
      limitations: ["Descriptive changes do not prove treatment effect."],
    },
  };
}

beforeAll(() => {
  vi.stubGlobal("fetch", vi.fn(async (path: string) => ({ ok: true, text: async () => "<svg></svg>", arrayBuffer: async () => new ArrayBuffer(path.endsWith(".ttf") ? 8 : 4) })));
  vi.stubGlobal("Image", class { src = ""; decode = async () => undefined; });
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:report") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { configurable: true, value: vi.fn(() => ({ drawImage: vi.fn() })) });
  Object.defineProperty(HTMLCanvasElement.prototype, "toBlob", { configurable: true, value: vi.fn((callback: (blob: Blob) => void) => callback(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }))) });
});

describe("professional report PDF generation", () => {
  it("renders a multi-section clinical report with explicit provenance", async () => {
    pages.length = 0;
    const { createProfessionalReportPdf } = await import("../src/domain/professional-report");
    const bytes = await createProfessionalReportPdf(report("clinician"), patient, "Dr Maya Chen");
    expect(Array.from(bytes)).toEqual([37, 80, 68, 70]);
    expect(pages.length).toBeGreaterThan(1);
    const text = pages.flatMap((page) => page.drawText.mock.calls.map((call) => String(call[0]))).join(" ");
    expect(text).toContain("Scientific foundations and provenance");
    expect(text).toContain("Progress at a glance");
    expect(text).toContain("Circle: Parent");
    expect(text).toContain("Square: Teacher");
    expect(text).toContain("CGI-I clinician ratings");
    expect(text).toContain("3, minimally improved");
    expect(text).toContain("-3");
    expect(text).not.toContain("reported Answered");
    expect(text).toContain("Raw recorded values only");
    expect(text).toContain("Blood pressure history");
    expect(text).toContain("Sleep record");
    expect(text).toContain("Missing values were not imputed");
    expect(text).toContain("Child perspective");
    expect(text).toContain("pre-treatment physical record");
    expect(text).not.toContain("CDC reference curves");
    expect(text.match(/not presented as proven treatment effects/g)).toHaveLength(1);
    expect(text).toContain("Private expert evaluation");
  });

  it("keeps persistent teacher identities in separate longitudinal series", async () => {
    const { buildReportMeasurementSeries } = await import("../src/domain/professional-report");
    const series = buildReportMeasurementSeries([
      { observedOn: "2026-09-01", informant: "teacher", raterKey: "teacher-a", raterName: "Class teacher", instrumentKey: "swan", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", values: { inattention: 1 } },
      { observedOn: "2026-11-01", informant: "teacher", raterKey: "teacher-a", raterName: "Updated label", instrumentKey: "swan", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", values: { inattention: 2 } },
      { observedOn: "2026-11-01", informant: "teacher", raterKey: "teacher-b", raterName: "Class teacher", instrumentKey: "swan", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", values: { inattention: 3 } },
    ]);
    expect(series).toHaveLength(2);
    expect(series.find((item) => item.raterKey === "teacher-a")?.points).toHaveLength(2);
    expect(series.find((item) => item.raterKey === "teacher-b")?.points).toHaveLength(1);
  });

  it("renders the restricted family summary and draft watermark", async () => {
    pages.length = 0;
    const { createProfessionalReportPdf } = await import("../src/domain/professional-report");
    await createProfessionalReportPdf(report("family", "draft"), patient, "Dr Maya Chen");
    const text = pages.flatMap((page) => page.drawText.mock.calls.map((call) => String(call[0]))).join(" ");
    expect(text).toContain("Urgent help");
    expect(text).toContain("Lifeline on 13 11 14");
    expect(text).toContain("Kids Helpline on 1800 55 1800");
    expect(text).toContain("DRAFT");
    expect(text).not.toContain("Teacher contribution");
  });

  it("omits empty family treatment decisions and includes strengths and outstanding information", async () => {
    pages.length = 0;
    const { createProfessionalReportPdf } = await import("../src/domain/professional-report");
    const source = report("family");
    const familyReport = { ...source, content: { ...source.content, treatmentDecisions: "", outstanding: "We are still waiting for Priya's teacher's questionnaire.", reportData: { ...(source.content.reportData as any), strengths: [{ reflection: "Creative problem solving." }] } } };
    await createProfessionalReportPdf(familyReport, patient, "Dr Maya Chen");
    const text = pages.flatMap((page) => page.drawText.mock.calls.map((call) => String(call[0]))).join(" ");
    expect(text).toContain("What's going well");
    expect(text).toContain("Creative problem solving.");
    expect(text).toContain("We are still waiting for Priya's teacher's questionnaire.");
    expect(text).not.toContain("Treatment decisions shared with you");
  });

  it("uses the controlled document title for additional report families", async () => {
    pages.length = 0;
    const { createProfessionalReportPdf } = await import("../src/domain/professional-report");
    const gpReport = { ...report("clinician"), title: "GP Progress Letter", documentType: "primary_care_update" as const, content: { ...report("clinician").content, practice: { name: "Harbour Paediatrics", address: "1 Example Street", phone: "02 9000 0000" }, gp: { name: "Dr Taylor", address: "2 Example Road" }, clinician: { role: "Clinician", providerNumber: "Not applicable in synthetic evaluation" }, gpSummary: "A concise clinician-authored update for primary care.", plan: "Continue the agreed monitoring plan." } };
    await createProfessionalReportPdf(gpReport, patient, "Dr Maya Chen");
    const text = pages.flatMap((page) => page.drawText.mock.calls.map((call) => String(call[0]))).join(" ");
    expect(text).toContain("Dear Dr Taylor");
    expect(text).toContain("GP PROGRESS LETTER");
    expect(text).toContain("Provider number: Not applicable in synthetic evaluation");
    expect(text).toContain("SWAN and WFIRS-P: higher scores mean more difficulty. Changes are descriptive and do not establish treatment effect.");
    expect(text).not.toContain("Direction across compatible series");
    expect(text).not.toContain("Summary for the GP");
    expect(text).not.toContain("Clinical review report");
  });

  it("uses School Progress Summary for new school report generation", async () => {
    pages.length = 0;
    const { createProfessionalReportPdf } = await import("../src/domain/professional-report");
    const source = report("clinician");
    const schoolReport = { ...source, title: "School Progress Summary", documentType: "school_monitoring_summary" as const, templateVersion: 4, content: { ...source.content, reportData: { ...(source.content.reportData as any), measurements: [
      { observedOn: "2026-09-01", informant: "teacher", raterKey: "teacher-a", raterName: "Teacher", instrumentKey: "wfirs-p", instrumentVersion: "2011-10", scoringKey: "domain_mean", scoringVersion: "1", values: { school_learning: 1.2, school_behaviour: 0.8, social_activities: 1.6 } },
      { observedOn: "2026-11-01", informant: "teacher", raterKey: "teacher-a", raterName: "Teacher", instrumentKey: "wfirs-p", instrumentVersion: "2011-10", scoringKey: "domain_mean", scoringVersion: "1", values: { school_learning: 0.9, school_behaviour: 0.7, social_activities: 1.4 } },
    ], goals: [{ title: "Participate in morning learning", shareSchool: true }], strengths: [{ reflection: "Creative problem solving.", shareSchool: true }] }, school: { schoolName: "Synthetic Primary School", yearLevel: "Year 4", clinicianNote: "Continue the agreed classroom supports.", supports: ["Visual routine"], requests: ["Complete the next teacher questionnaire"] }, schoolConsent: { valid: true, authorisationId: "consent-1", grantedBy: "Synthetic parent", grantedAt: "2026-11-20", scope: ["school_progress_summary"], includeSocialFunctioning: false } } };
    await createProfessionalReportPdf(schoolReport, patient, "Dr Maya Chen");
    const text = pages.flatMap((page) => page.drawText.mock.calls.map((call) => String(call[0]))).join(" ");
    expect(text).toContain("SCHOOL PROGRESS SUMMARY");
    expect(text).not.toContain("SCHOOL MONITORING SUMMARY");
    expect(text).toContain("Shared with the family's consent");
    expect(text).not.toContain("Medication");
    expect(text).not.toContain("Social activities");
  });

  it("renders a compact data-consistent transfer summary", async () => {
    pages.length = 0;
    const { createProfessionalReportPdf } = await import("../src/domain/professional-report");
    const source = report("clinician");
    const transferReport = { ...source, title: "Transfer of Care Summary", documentType: "discharge_summary" as const, content: { ...source.content, transfer: { kind: "transfer", receivingClinician: "Dr Taylor", receivingService: "Synthetic service", fromService: "Threadline", date: "2026-11-28", reason: "Care is transferring.", summary: "Longitudinal measurement and family goals were reviewed.", handover: "Continue the agreed monitoring plan." }, openActions: [{ what: "Confirm the next measurement schedule." }], reportData: { ...(source.content.reportData as any), physicalHealth: [], medicationHistory: [{ occurredOn: "2026-10-21", medicationName: "Methylphenidate modified-release capsule", doseValue: 20, doseUnit: "mg", schedule: "20 mg each morning", eventType: "adherence_report" }], measurements: [{ observedOn: "2026-11-01", informant: "parent", raterKey: "parent-1", raterName: "Jo", instrumentKey: "wfirs-p", instrumentVersion: "v1", scoringKey: "mean", scoringVersion: "1", values: { overall: 1.22 } }] } } };
    await createProfessionalReportPdf(transferReport, patient, "Dr Maya Chen");
    const text = pages.flatMap((page) => page.drawText.mock.calls.map((call) => String(call[0]))).join(" ");
    expect(text).toContain("Age 9");
    expect(text).toContain("DOB 18 Apr 2017");
    expect(text).toContain("1 measurement record");
    expect(text).not.toContain("0 physical health records");
    expect(text).toContain("Treatment at transfer");
    expect(text).toContain("20 mg each morning");
    expect(text).toContain("1.22 on 1 Nov 2026 (Jo, parent)");
    expect(text).not.toContain("1.22 on 1 Nov 2026 to 1.22");
  });
});
