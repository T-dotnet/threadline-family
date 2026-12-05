export const syntheticEvidencePackage = {
  schemaVersion: "0.1",
  packageId: "b5753a3c-23e2-4eb1-bc1a-73a66890a83b",
  sourceSystem: "threadline.synthetic.navigator-fixture",
  sourceRecordId: "priya-evidence-v1",
  sourceVersion: "1",
  exportedAt: "2026-11-26T01:00:00.000Z",
  subject: { externalId: "patient-priya", namespace: "threadline.monitor.synthetic" },
  consent: { reference: "synthetic-demonstration-grant", scope: ["evidence.import"] },
  manifest: { algorithm: "sha256", checksum: "c96b4d6172c3c8c9780551fe7bc20809a8616ca61571cb3f288c4ff572963614" },
  items: [{
    sourceItemId: "navigator-observation-001",
    sourceVersion: "1",
    type: "observation",
    observedAt: "2026-11-24T08:00:00.000Z",
    recordedAt: "2026-11-24T10:00:00.000Z",
    reporter: { role: "parent", sourceId: "synthetic-parent" },
    collectedState: "answered",
    verification: "reported",
    payload: { summary: "Synthetic routine observation imported without clinical interpretation." },
  }],
} as const;

export const syntheticNavigatorEvidencePackage = {
  schemaVersion: "1.0",
  packageId: "5b1a57de-e4cf-4ad4-b23e-c40f8cf67b82",
  packageKind: "sealed_evidence_package",
  sourceSystem: "threadline.navigator.synthetic",
  sourceRecordId: "synthetic-priya-assessment-package",
  sourceVersion: "2",
  exportedAt: "2026-11-26T05:30:00.000Z",
  subject: { externalId: "patient-priya", namespace: "threadline.monitor.synthetic" },
  sharingAuthorisation: { reference: "synthetic-navigator-sharing-001", grantedAt: "2026-11-26T05:25:00.000Z", grantedByRole: "parent", scope: ["monitor.evidence.import"] },
  seal: { version: 2, manifestHash: "4f6a596b61a2b2b202f45bfa9af5f5198db10b17d9a25f775c0df34b4e48dbea", sealedAt: "2026-11-26T05:20:00.000Z", guidelineVersion: "synthetic-reference-v1" },
  manifest: { algorithm: "sha256", checksum: "50b5b0f32c3150b9d502ba4f609a49e27b8b30e3b02a68c74c2ce7084c79652d" },
  items: [
    { sourceItemId: "background-001", sourceVersion: "1", category: "developmental_clinical_background", status: "final", observedAt: "2024-02-10T00:00:00.000Z", recordedAt: "2026-11-01T03:00:00.000Z", informant: { role: "parent", sourceId: "synthetic-parent", displayLabel: "Parent" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { summary: "Synthetic developmental background retained for clinician review." } },
    { sourceItemId: "concern-001", sourceVersion: "1", category: "presenting_concern", status: "final", observedAt: "2026-10-15T00:00:00.000Z", recordedAt: "2026-11-01T03:05:00.000Z", informant: { role: "parent", sourceId: "synthetic-parent", displayLabel: "Parent" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { summary: "Synthetic concern about sustaining routines across home and school." } },
    { sourceItemId: "perspective-parent-001", sourceVersion: "1", category: "perspective", status: "final", recordedAt: "2026-11-01T03:10:00.000Z", informant: { role: "parent", sourceId: "synthetic-parent", displayLabel: "Parent perspective" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { perspective: "Parent", summary: "Synthetic parent perspective." } },
    { sourceItemId: "perspective-teacher-001", sourceVersion: "1", category: "perspective", status: "final", recordedAt: "2026-11-03T01:00:00.000Z", informant: { role: "teacher", sourceId: "synthetic-teacher", displayLabel: "Teacher perspective" }, provenance: "teacher_submission", collectedState: "answered", verification: "reported", payload: { perspective: "Teacher", summary: "Synthetic teacher perspective retained separately." } },
    { sourceItemId: "perspective-child-001", sourceVersion: "1", category: "perspective", status: "final", recordedAt: "2026-11-04T01:00:00.000Z", informant: { role: "child", sourceId: "synthetic-child", displayLabel: "Child perspective" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { perspective: "Child", summary: "Synthetic child perspective with assistance attribution retained at source." } },
    { sourceItemId: "measurement-001", sourceVersion: "1", category: "historical_measurement", status: "final", observedAt: "2026-09-15T01:00:00.000Z", recordedAt: "2026-09-15T01:20:00.000Z", informant: { role: "teacher", sourceId: "synthetic-teacher", displayLabel: "Teacher contribution" }, provenance: "questionnaire_import", collectedState: "answered", verification: "reported", payload: { scoring: { values: { inattention: 0.75 }, missingAsZero: false }, historical: true }, instrument: { key: "swan", version: "phenx-px121502", displayName: "SWAN Rating Scale", definitionHash: "af863e88266d6181f1d9053096ea336497fde1f60fad8c82b96b4bc7ae71a4f6", scoringMethodologyKey: "swan_domain_mean", scoringMethodologyVersion: "phenx-px121502-domain-mean-v1" }, responses: [{ itemKey: "synthetic-swan-teacher-i01", state: "answered", rawValue: 1 }, { itemKey: "synthetic-swan-teacher-i02", state: "not_collected", rawValue: null }] },
    { sourceItemId: "strength-001", sourceVersion: "1", category: "strength", status: "final", recordedAt: "2026-11-01T03:20:00.000Z", informant: { role: "parent", displayLabel: "Parent" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { summary: "Synthetic strength in creative problem solving." } },
    { sourceItemId: "support-001", sourceVersion: "1", category: "support_strategy", status: "final", recordedAt: "2026-11-01T03:25:00.000Z", informant: { role: "parent", displayLabel: "Parent" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { summary: "Synthetic visual routine support already in use." } },
    { sourceItemId: "priority-001", sourceVersion: "1", category: "family_priority", status: "final", recordedAt: "2026-11-01T03:30:00.000Z", informant: { role: "parent", displayLabel: "Parent" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { summary: "Family priority is a calmer morning routine." } },
    { sourceItemId: "goal-candidate-001", sourceVersion: "1", category: "candidate_goal", status: "final", recordedAt: "2026-11-01T03:35:00.000Z", informant: { role: "parent", displayLabel: "Parent" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { summary: "Candidate only: complete the morning routine with fewer prompts.", confirmedClinicalGoal: false } },
    { sourceItemId: "observation-001", sourceVersion: "1", category: "historical_observation", status: "final", observedAt: "2026-10-20T00:00:00.000Z", recordedAt: "2026-11-01T03:40:00.000Z", informant: { role: "parent", displayLabel: "Parent" }, provenance: "observation_note", collectedState: "answered", verification: "reported", payload: { summary: "Synthetic historical observation." } },
    { sourceItemId: "document-001", sourceVersion: "1", category: "document_metadata", status: "final", recordedAt: "2026-11-01T03:45:00.000Z", informant: { role: "document", displayLabel: "Uploaded document" }, provenance: "document_upload", collectedState: "answered", verification: "not_verified", payload: { summary: "Metadata only. Document content is not included in this fixture." }, sourceDocument: { sourceDocumentId: "synthetic-document-001", filename: "synthetic-school-summary.pdf", mediaType: "application/pdf", checksum: "3b6e3f6be8e59ef50a4332c2ac062d4bbdf528a3783955165e986ffd9b948d73", recordedAt: "2026-11-01T03:45:00.000Z" } },
    { sourceItemId: "outstanding-001", sourceVersion: "1", category: "outstanding_information", status: "final", recordedAt: "2026-11-01T03:50:00.000Z", informant: { role: "parent", displayLabel: "Parent" }, provenance: "manual_entry", collectedState: "not_collected", verification: "not_verified", payload: { summary: "Updated school observations remain outstanding." } },
    { sourceItemId: "finding-001", sourceVersion: "1", category: "clinician_finding", status: "final", observedAt: "2026-11-05T00:00:00.000Z", recordedAt: "2026-11-05T01:00:00.000Z", informant: { role: "clinician", sourceId: "synthetic-navigator-clinician", displayLabel: "Clinician" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { summary: "Synthetic prior clinician finding supplied as historical evidence, not a current Monitor determination." } },
  ],
} as const;

export const syntheticMeasurementImport = {
  schemaVersion: "0.1",
  importId: "9a90f522-2b72-4b58-82ae-f7f86beeb711",
  sourceSystem: "threadline.synthetic.measurement-fixture",
  sourceRecordId: "priya-parent-swan-v1",
  sourceVersion: "1",
  recordedAt: "2026-11-26T02:00:00.000Z",
  subject: { externalId: "patient-priya", namespace: "threadline.monitor.synthetic" },
  instrument: {
    key: "swan",
    version: "phenx-px121502",
    displayName: "SWAN Rating Scale",
    scoringMethod: "Original responses retained. No score calculated by Monitor Phase 1.",
  },
  respondent: "parent",
  manifest: { algorithm: "sha256", checksum: "7bb40b409c7e2a127ab3fecf78a3f8f04745aadcf406cbdf6276f03e54835e47" },
  responses: [
    { itemKey: "synthetic-item-01", state: "answered", rawValue: 1 },
    { itemKey: "synthetic-item-02", state: "not_collected", rawValue: null },
  ],
} as const;

/**
 * Representative structured exchange from the synthetic snap5.org ecosystem.
 * It uses the interim SWAN identity currently present in the read-only SNAP-5
 * technical foundation. It is not a SNAP-5 instrument definition and does not
 * imply equivalence between SWAN, SNAP-IV or SNAP-5.
 */
export const syntheticSnap5Exchange = {
  schemaVersion: "1.0",
  exchangeId: "481ec5f5-b8f7-4d4b-936b-a77bcad3914b",
  sourceSystem: "threadline.snap5.synthetic",
  sourceRecordId: "synthetic-priya-swan-parent-2026-11-20",
  sourceVersion: "1",
  exportedAt: "2026-11-26T04:30:00.000Z",
  submittedAt: "2026-11-20T09:12:00.000Z",
  measuredAt: "2026-11-20T09:00:00.000Z",
  subject: { externalId: "patient-priya", namespace: "threadline.monitor.synthetic" },
  sharingAuthorisation: {
    reference: "synthetic-sharing-authorisation-snap5-001",
    grantedAt: "2026-11-26T04:25:00.000Z",
    grantedByRole: "parent",
    scope: ["monitor.measurement.import"],
  },
  instrument: {
    key: "swan",
    version: "phenx-px121502",
    displayName: "SWAN Rating Scale",
    definitionHash: "af863e88266d6181f1d9053096ea336497fde1f60fad8c82b96b4bc7ae71a4f6",
  },
  informant: { role: "parent", sourceId: "synthetic-snap5-parent", displayLabel: "Parent contribution" },
  scoring: {
    methodologyKey: "swan_domain_mean",
    methodologyVersion: "phenx-px121502-domain-mean-v1",
    calculatedAt: "2026-11-20T09:12:01.000Z",
    values: { inattention: 0.5, hyperactivity_impulsivity: -0.25 },
    answeredCounts: { inattention: 2, hyperactivity_impulsivity: 2 },
    missingAsZero: false,
    calculationProvenance: { engine: "snap5.synthetic.fixture", definitionPinned: true, clinicalInterpretation: false },
  },
  manifest: { algorithm: "sha256", checksum: "4edc7fb5a72513c13f663271f4a522565e6e8d70c78b5c9e371c1a3b34d0e8ca" },
  responses: [
    { itemKey: "synthetic-swan-i01", state: "answered", rawValue: 1 },
    { itemKey: "synthetic-swan-i02", state: "answered", rawValue: 0 },
    { itemKey: "synthetic-swan-h01", state: "answered", rawValue: -1 },
    { itemKey: "synthetic-swan-h02", state: "answered", rawValue: 0 },
  ],
} as const;
