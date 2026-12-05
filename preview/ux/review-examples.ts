import type { DemoState, ReviewConfiguration, ReviewInstance, ReviewReport, ReviewSection } from "../../src/domain/model";

export const exampleReviewConfiguration: ReviewConfiguration = {
  id: "ux-review-configuration", key: "local_ux_review", version: 1,
  name: "Local review example", provisional: true,
  applicableReviewTypes: ["continuing_care", "treatment_optimisation", "ad_hoc"],
  sections: [
    { key: "preparation", label: "Review preparation" }, { key: "symptoms", label: "Symptoms and functioning" },
    { key: "treatment", label: "Treatment and tolerability" }, { key: "physical", label: "Physical health" },
    { key: "goals", label: "Goals and priorities" }, { key: "findings", label: "Clinical findings and decisions" },
    { key: "actions", label: "Agreed actions and next review" }, { key: "report", label: "Review and approve report" },
  ],
  checklist: [], sourceReferences: ["Local synthetic interface fixture v1, 2 December 2026"],
};

export function exampleReport(review: ReviewInstance, audience: "clinician" | "family", content: Record<string, unknown>, status: "draft" | "approved" = "draft"): ReviewReport {
  const timestamp = review.approvedAt ?? review.createdAt;
  return {
    id: `${review.id}-${audience}`, reviewId: review.id, patientId: review.patientId, audience,
    version: 1, status, title: audience === "clinician" ? "Clinical review report" : "Family review summary",
    documentType: audience === "clinician" ? "clinical_review" : "family_summary",
    templateKey: "local_synthetic_example", templateVersion: 1,
    content: { ...content, limitations: ["Synthetic interface example only. Not a clinical record or clinical advice."] },
    sourceSnapshot: { syntheticExample: true, fixtureVersion: 1 }, generationProvenance: { generator: "local_ui_fixture", version: 1 },
    reviewerId: review.reviewerId, authorId: review.reviewerId, approvedBy: status === "approved" ? review.reviewerId : null,
    evidenceSnapshot: [], approvedAt: status === "approved" ? timestamp : null,
    supersedesId: null, revokedAt: null, revocationReason: "", sharingStatus: "withheld", sharedAt: null, sharedBy: null, createdAt: timestamp,
  };
}

export function seedReviewExamples(state: DemoState, patientId: string, reviewerId: string) {
  state.reviewConfigurations = [exampleReviewConfiguration];
  const review = (id: string, date: string, status: ReviewInstance["status"], previousReviewId: string | null): ReviewInstance => ({
    id, patientId, reviewerId, reviewType: "continuing_care", status,
    configurationKey: exampleReviewConfiguration.key, configurationVersion: 1,
    scheduledOn: date, startedAt: `${date}T00:30:00Z`, approvedAt: status === "in_progress" ? null : `${date}T01:00:00Z`,
    previousReviewId, preparationSnapshot: { syntheticExample: true, fixtureVersion: 1 }, createdAt: `${date}T00:30:00Z`,
  });
  const older = review("ux-review-october", "2026-10-30", "approved", null);
  const recent = review("ux-review-november", "2026-11-28", "shared", older.id);
  const current = review("ux-review-current", "2026-12-02", "in_progress", recent.id);
  state.reviewInstances = [older, recent, current];
  const content: Record<string, Record<string, string>> = {
    symptoms: { progress: "The family brought notes about everyday morning routines.", perspectives: "Anika would like more time for music before school. This is illustrative content for the review layout." },
    treatment: { treatmentDiscussion: "No treatment decision is supplied in this interface example.", sleepDiscussion: "The parent's recorded uncertainty is retained; no sleep conclusion is inferred." },
    physical: { physicalDiscussion: "No physical health finding has been added to this example.", referenceDiscussion: "No reference comparison or automated interpretation is supplied." },
    goals: { goalsDiscussion: "Morning routine remains the family's example priority. Anika's interest in music is recorded as a strength." },
    findings: { findings: "Draft example: discussed the family's notes and the information available for the conversation.", decisions: "Draft example: agree which questions to bring to the next discussion.", familyDiscussion: "We talked about your morning routine and what you would like to discuss next." },
    actions: { actions: "Family: bring the morning-routine notes to the next conversation.\nClinician: record the questions agreed with the family.", supportStrategies: "No treatment or support recommendation is supplied.", responsibilities: "Family and reviewing clinician.", familyNextSteps: "Bring your notes and any questions you would like to talk through.", nextReviewDate: "2026-12-07" },
  };
  state.reviewSections = Object.entries(content).map(([sectionKey, sectionContent]): ReviewSection => ({
    id: `${current.id}-${sectionKey}`, reviewId: current.id, patientId, sectionKey,
    status: ["findings", "actions"].includes(sectionKey) ? "in_progress" : "reviewed", content: sectionContent,
    sourceReferences: [], statusReason: "", updatedAt: "2026-12-02T01:00:00Z",
  }));
  state.reviewReports = [];
  for (const [item, summary, actions, nextReviewDate] of [
    [older, "We discussed the family's priorities and chose the morning routine as an everyday goal to record.", "Family: note what you would like to discuss about mornings.\nClinician: record the family's questions for the next conversation.", "2026-11-28"],
    [recent, "We talked through the morning-routine notes, Anika's interest in music and the questions the family wanted to bring forward.", "Family: bring the next set of morning-routine notes.\nClinician: bring together the available information for the next discussion.", "2026-12-07"],
  ] as const) {
    const carePlan = { agreedActions: actions, nextReviewDate, responsibilities: "Family and reviewing clinician" };
    const reportData = { reviewDate: item.scheduledOn, nextReviewDate, measurements: [], medicationHistory: [], physicalHealth: [], roles: { reviewingClinician: { name: "Local UX reviewer" }, author: { name: "Local UX reviewer" }, approver: { name: "Local UX reviewer" } } };
    const clinical = exampleReport(item, "clinician", { summary, carePlan, reportData, sections: { findings: { findings: summary }, actions: { actions, nextReviewDate } } }, "approved");
    const family = exampleReport(item, "family", { whatWasDiscussed: summary, familyNarrative: summary, actions, familyNextSteps: "Bring your notes and the questions you would like to talk through.", nextReviewDate, reportData }, "approved");
    if (item.id === recent.id) { family.sharingStatus = "shared"; family.sharedAt = item.approvedAt; family.sharedBy = reviewerId; }
    state.reviewReports.push(clinical, family);
  }
}
