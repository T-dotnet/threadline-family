import { describe, expect, it } from "vitest";
import { createMonitorFhirBundle, parseMonitorFhirRoundTrip, validateMonitorFhirBundle } from "../src/domain/fhir-r4";
import { buildSmartAuthorizationUrl, closeSmartLaunchSession, createSmartLaunchSession, parseSmartConfiguration, validateSmartCallback, validateSmartTokenContext } from "../src/domain/smart-launch";
import { parseVerifiedStructuredReviewReturn, produceStructuredReviewReturn, StructuredReviewLedger } from "../src/domain/structured-review-exchange";

describe("Goal C FHIR R4 internal mapping", () => {
  it("maps Monitor facts into a referentially complete synthetic R4 collection without invented external terminology", () => {
    const bundle = createMonitorFhirBundle({
      bundleId: "goal-c-bundle", generatedAt: "2026-11-27T05:00:00.000Z",
      patient: { id: "patient-priya", externalId: "patient-priya", namespace: "threadline.monitor.synthetic", givenName: "Priya", birthDate: "2016-08-10" },
      practitioner: { id: "clinician-synthetic", externalId: "clinician-synthetic", namespace: "threadline.monitor.synthetic", displayName: "Synthetic Clinician" },
      consent: { id: "consent-1", reference: "synthetic-authority", grantedAt: "2026-11-27T04:00:00.000Z", status: "active", scope: "fhir-export" },
      questionnaire: { id: "questionnaire-swan", canonicalKey: "swan", version: "phenx-px121502", title: "SWAN Rating Scale", status: "active" },
      questionnaireResponse: { id: "response-1", questionnaireId: "questionnaire-swan", authoredAt: "2026-11-27T04:10:00.000Z", informantDisplay: "Synthetic parent", items: [{ linkId: "synthetic-item-1", value: 1 }, { linkId: "synthetic-item-2", value: null, missingState: "not_collected" }] },
      observations: [{ id: "observation-1", code: "swan-inattention-mean", display: "Recorded SWAN inattention domain mean", effectiveAt: "2026-11-27T04:10:00.000Z", value: 0.5, sourceReference: "response-1" }],
      medicationHistory: [{ id: "medication-1", medicationText: "Synthetic medication history entry", status: "active", effectiveStart: "2026-10-01" }],
      conditions: [{ id: "condition-1", clinicianRecordedText: "Synthetic clinician-recorded condition", recordedAt: "2026-11-27T04:00:00.000Z", clinicalStatus: "active" }],
      carePlan: { id: "careplan-1", title: "Synthetic monitoring plan", status: "active", intent: "plan", activities: ["Review synthetic monitoring record"] },
      documentReference: { id: "document-1", title: "Synthetic approved report", mediaType: "application/pdf", checksumSha256: "a".repeat(64), createdAt: "2026-11-27T04:30:00.000Z" },
      diagnosticReport: { id: "report-1", title: "Synthetic clinical review report", issuedAt: "2026-11-27T04:30:00.000Z", conclusion: "Clinician-authored synthetic report conclusion.", documentReferenceId: "document-1" },
    });
    expect(validateMonitorFhirBundle(bundle)).toEqual({ valid: true, errors: [], fhirVersion: "4.0.1", conformanceClaim: "internal_mapping_only" });
    expect(bundle.entry.map(({ resource }) => resource.resourceType)).toEqual(expect.arrayContaining(["Patient", "Practitioner", "Questionnaire", "QuestionnaireResponse", "Observation", "MedicationStatement", "Condition", "CarePlan", "DiagnosticReport", "DocumentReference", "Provenance", "Consent"]));
    expect(parseMonitorFhirRoundTrip(bundle)).toMatchObject({
      patient: { id: "patient-priya", identifiers: [{ system: "threadline.monitor.synthetic", value: "patient-priya" }] },
      questionnaire: { id: "questionnaire-swan", canonicalKey: "swan", version: "phenx-px121502", status: "active" },
      questionnaireResponse: { id: "response-1", questionnaireId: "questionnaire-swan", informantDisplay: "Synthetic parent", items: [{ linkId: "synthetic-item-1", value: 1 }, { linkId: "synthetic-item-2", value: null, missingState: "not_collected" }] },
      observations: [{ id: "observation-1", code: "swan-inattention-mean", value: 0.5, sourceReference: "response-1" }],
    });
  });

  it("rejects unresolved internal references and external terminology claims", () => {
    const invalid = { resourceType: "Bundle", id: "invalid", type: "collection", timestamp: "2026-11-27T05:00:00.000Z", meta: { tag: [{ system: "https://monitor.threadline.com.au/fhir/CodeSystem/internal-monitoring", code: "synthetic" }] }, entry: [{ fullUrl: "urn:uuid:o1", resource: { resourceType: "Observation", id: "o1", subject: { reference: "Patient/missing" }, code: { coding: [{ system: "http://loinc.org", code: "invented" }] } } }] };
    const result = validateMonitorFhirBundle(invalid);
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("Unresolved"), expect.stringContaining("not authorised")]));
  });
});

describe("Goal C SMART on FHIR launch foundation", () => {
  const configuration = { authorization_endpoint: "https://synthetic-ehr.example/authorize", token_endpoint: "https://synthetic-ehr.example/token", revocation_endpoint: "https://synthetic-ehr.example/revoke", capabilities: ["launch-ehr", "client-public"], code_challenge_methods_supported: ["S256"], grant_types_supported: ["authorization_code"], scopes_supported: ["launch", "launch/patient", "openid", "fhirUser", "patient/Patient.rs"] };
  it("performs discovery, PKCE launch, state validation, patient matching and revocation", async () => {
    expect(parseSmartConfiguration(configuration).authorization_endpoint).toContain("authorize");
    const session = await createSmartLaunchSession({ issuer: "https://synthetic-ehr.example/fhir", launch: "opaque-launch", requestedScopes: ["launch", "launch/patient", "openid", "fhirUser", "patient/Patient.rs"], expectedPatientId: "ehr-patient-123", now: new Date("2026-11-27T04:00:00.000Z") });
    const url = buildSmartAuthorizationUrl({ session: { ...session, expiresAt: "2099-01-01T00:00:00.000Z" }, configuration, clientId: "monitor-synthetic", redirectUri: "https://monitor.example/smart/callback" });
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(validateSmartCallback({ session, state: session.state, code: "synthetic-code", now: new Date("2026-11-27T04:01:00.000Z") }).codeVerifier).toBe(session.codeVerifier);
    expect(validateSmartTokenContext({ session, token: { token_type: "Bearer", expires_in: 300, scope: "launch patient/Patient.rs", patient: "ehr-patient-123", access_token: "synthetic-token" } }).patientId).toBe("ehr-patient-123");
    expect(closeSmartLaunchSession(session, "revoked").status).toBe("revoked");
  });

  it("rejects plain PKCE, state mismatch, excessive scopes and patient mismatch", async () => {
    expect(() => parseSmartConfiguration({ ...configuration, code_challenge_methods_supported: ["plain"] })).toThrow("S256");
    await expect(createSmartLaunchSession({ issuer: "https://synthetic-ehr.example/fhir", launch: "x", requestedScopes: ["patient/*.cruds"] })).rejects.toThrow("excessive");
    const session = await createSmartLaunchSession({ issuer: "https://synthetic-ehr.example/fhir", launch: "x", requestedScopes: ["launch", "patient/Patient.rs"], expectedPatientId: "expected", now: new Date("2026-11-27T04:00:00.000Z") });
    expect(() => validateSmartCallback({ session, state: "wrong", code: "code", now: new Date("2026-11-27T04:01:00.000Z") })).toThrow("state");
    expect(() => validateSmartTokenContext({ session, token: { token_type: "Bearer", expires_in: 300, scope: "patient/Patient.rs", patient: "wrong", access_token: "token" } })).toThrow("patient context");
  });
});

describe("Goal C provider-independent structured review return", () => {
  it("validates authority, checksum, duplicate handling and corrections", async () => {
    const initial = await structuredReview("68f96767-3eb7-46b7-9e19-8ad8cf221226", "1");
    const parsed = await parseVerifiedStructuredReviewReturn(initial);
    const ledger = new StructuredReviewLedger();
    expect(ledger.import(parsed).outcome).toBe("imported");
    expect(ledger.import(parsed).outcome).toBe("duplicate");
    const correction = await structuredReview("22ee902c-6815-4ea1-b50f-8da92f07dcf8", "2", { supersedesReturnId: initial.returnId, reason: "Synthetic factual correction" });
    expect(ledger.import(await parseVerifiedStructuredReviewReturn(correction)).outcome).toBe("corrected");
  });
});

function structuredReview(returnId: string, sourceVersion: string, correction?: { supersedesReturnId: string; reason: string }) {
  return produceStructuredReviewReturn({ returnId, sourceSystem: "synthetic.smartforms.adapter", sourceRecordId: "review-priya", sourceVersion, submittedAt: "2026-11-27T05:00:00.000Z", subject: { externalId: "patient-priya", namespace: "threadline.monitor.synthetic" }, clinician: { externalId: "clinician-synthetic", namespace: "synthetic.provider", displayName: "Synthetic Clinician" }, authorisation: { reference: "synthetic-review-authority", scope: ["monitor.structured-review.import"], grantedAt: "2026-11-27T04:55:00.000Z" }, review: { reviewType: "routine", occurredAt: "2026-11-27T04:30:00.000Z", facts: [{ key: "weight", value: 35.2, recordedAt: "2026-11-27T04:30:00.000Z", sourceReference: "synthetic-review", verification: "clinician_recorded" }], clinicianSummary: "Synthetic clinician-authored summary.", agreedActions: [{ action: "Continue synthetic monitoring", ownerRole: "clinician", dueOn: "2027-02-27", sourceReference: "synthetic-review" }], nextReviewOn: "2027-02-27" }, ...(correction ? { correction } : {}) });
}
