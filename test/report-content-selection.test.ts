import { describe, expect, it } from "vitest";
import { containsSchoolProhibitedContent, selectAudienceContent, validateReportForApproval } from "../src/domain/report-content-selection";

function schoolContent(includeSocialFunctioning = false) {
  return {
    reportData: {
      reviewDate: "2026-11-28", nextReviewDate: "2027-02-28",
      medicationHistory: [{ medicationName: "Must not leave clinical record" }],
      physicalHealth: [{ weightKg: 31 }],
      goals: [{ title: "School goal", shareSchool: true }, { title: "Private goal", shareSchool: false }],
      strengths: [{ reflection: "Creative", shareSchool: true }],
      measurements: [
        { informant: "parent", values: { school_learning: 2 } },
        { informant: "teacher", values: { school_learning: 1, school_behaviour: 0.5, social_activities: 1.5, family: 2 } },
      ],
    },
    school: { schoolName: "Synthetic School", yearLevel: "Year 4", clinicianNote: "Continue agreed supports.", supports: ["Visual routine"], requests: ["Complete the next check-in"] },
    schoolConsent: { valid: true, grantedBy: "Synthetic parent", grantedAt: "2026-11-20", scope: ["school_progress_summary"], includeSocialFunctioning },
  };
}

describe("MON-015 audience-specific report selection", () => {
  it("fails closed when school authority is absent", () => {
    expect(validateReportForApproval("school_monitoring_summary", {})).toContain("schoolConsent.valid");
    expect(() => selectAudienceContent("school_monitoring_summary", {})).toThrow(/authorisation is incomplete/i);
  });

  it("removes prohibited clinical and family information before school rendering", () => {
    const selected = selectAudienceContent("school_monitoring_summary", schoolContent());
    expect(containsSchoolProhibitedContent(selected)).toBe(false);
    expect(selected.reportData.goals).toEqual([{ title: "School goal", shareSchool: true }]);
    expect(selected.reportData.measurements).toHaveLength(1);
    expect(selected.reportData.measurements[0].values).toEqual({ school_learning: 1, school_behaviour: 0.5 });
  });

  it("includes social functioning only under explicit authority", () => {
    const selected = selectAudienceContent("school_monitoring_summary", schoolContent(true));
    expect(selected.reportData.measurements[0].values.social_activities).toBe(1.5);
  });

  it("checks purpose-specific required information", () => {
    expect(validateReportForApproval("primary_care_update", {})).toEqual(["practice.name", "gp.name", "gp.address", "gpSummary", "clinician.providerNumber"]);
    expect(validateReportForApproval("discharge_summary", {})).toEqual(["transfer.receivingClinician", "transfer.receivingService", "transfer.reason", "transfer.summary", "transfer.date"]);
  });
});
