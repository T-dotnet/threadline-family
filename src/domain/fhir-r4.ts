import { z } from "zod";

export const FHIR_R4_VERSION = "4.0.1";
export const MONITOR_IDENTIFIER_SYSTEM = "https://monitor.threadline.com.au/fhir/identifier/synthetic";
export const MONITOR_CODE_SYSTEM = "https://monitor.threadline.com.au/fhir/CodeSystem/internal-monitoring";

const fhirResourceSchema = z.object({ resourceType: z.string().min(1), id: z.string().regex(/^[A-Za-z0-9\-.]{1,64}$/) }).passthrough();
export const monitorFhirBundleSchema = z.object({
  resourceType: z.literal("Bundle"),
  id: z.string().regex(/^[A-Za-z0-9\-.]{1,64}$/),
  type: z.literal("collection"),
  timestamp: z.string().datetime(),
  meta: z.object({ tag: z.array(z.object({ system: z.string().url(), code: z.literal("synthetic") })) }),
  entry: z.array(z.object({ fullUrl: z.string().regex(/^urn:uuid:/), resource: fhirResourceSchema })).min(1),
});

export type MonitorFhirBundle = z.infer<typeof monitorFhirBundleSchema>;

export function createMonitorFhirBundle(input: {
  bundleId: string;
  generatedAt: string;
  patient: { id: string; externalId: string; namespace: string; givenName: string; familyName?: string; birthDate?: string | null };
  practitioner: { id: string; externalId: string; namespace: string; displayName: string };
  consent: { id: string; reference: string; grantedAt: string; status: "active" | "inactive"; scope: string };
  questionnaire?: { id: string; canonicalKey: string; version: string; title: string; status: "active" | "retired" | "unknown" };
  questionnaireResponse?: { id: string; questionnaireId: string; authoredAt: string; informantDisplay: string; items: Array<{ linkId: string; value: string | number | boolean | null; missingState?: "nil" | "not_applicable" | "not_collected" }> };
  observations?: Array<{ id: string; code: string; display: string; effectiveAt: string; value: number; unit?: string; sourceReference: string }>;
  medicationHistory?: Array<{ id: string; medicationText: string; status: "active" | "completed" | "stopped" | "unknown"; effectiveStart?: string; effectiveEnd?: string }>;
  conditions?: Array<{ id: string; clinicianRecordedText: string; recordedAt: string; clinicalStatus?: "active" | "inactive" | "resolved" }>;
  carePlan?: { id: string; title: string; status: "draft" | "active" | "completed"; intent: "plan"; activities: string[] };
  diagnosticReport?: { id: string; title: string; issuedAt: string; conclusion: string; documentReferenceId?: string };
  documentReference?: { id: string; title: string; mediaType: string; checksumSha256: string; createdAt: string };
}) {
  const patientRef = `Patient/${input.patient.id}`;
  const practitionerRef = `Practitioner/${input.practitioner.id}`;
  const entries: Array<{ fullUrl: string; resource: Record<string, unknown> }> = [];
  const add = (resource: Record<string, unknown> & { resourceType: string; id: string }) => entries.push({ fullUrl: `urn:uuid:${resource.id}`, resource });
  add({ resourceType: "Patient", id: input.patient.id, identifier: [{ system: input.patient.namespace, value: input.patient.externalId }], name: [{ use: "usual", given: [input.patient.givenName], ...(input.patient.familyName ? { family: input.patient.familyName } : {}) }], ...(input.patient.birthDate ? { birthDate: input.patient.birthDate } : {}) });
  add({ resourceType: "Practitioner", id: input.practitioner.id, identifier: [{ system: input.practitioner.namespace, value: input.practitioner.externalId }], name: [{ text: input.practitioner.displayName }] });
  add({ resourceType: "Consent", id: input.consent.id, status: input.consent.status, scope: { coding: [{ system: MONITOR_CODE_SYSTEM, code: input.consent.scope, display: "Monitor exchange authority" }] }, patient: { reference: patientRef }, dateTime: input.consent.grantedAt, performer: [{ reference: practitionerRef }], sourceReference: { display: input.consent.reference }, provision: { type: input.consent.status === "active" ? "permit" : "deny" } });
  if (input.questionnaire) add({ resourceType: "Questionnaire", id: input.questionnaire.id, url: `https://monitor.threadline.com.au/fhir/Questionnaire/${input.questionnaire.canonicalKey}`, version: input.questionnaire.version, name: input.questionnaire.canonicalKey, title: input.questionnaire.title, status: input.questionnaire.status, subjectType: ["Patient"], description: "Metadata-only internal representation. Licensed item wording is included only when separately authorised." });
  if (input.questionnaireResponse) add({ resourceType: "QuestionnaireResponse", id: input.questionnaireResponse.id, questionnaire: `Questionnaire/${input.questionnaireResponse.questionnaireId}`, status: "completed", subject: { reference: patientRef }, author: { display: input.questionnaireResponse.informantDisplay }, authored: input.questionnaireResponse.authoredAt, item: input.questionnaireResponse.items.map((item) => ({ linkId: item.linkId, ...(item.missingState ? { extension: [{ url: "https://monitor.threadline.com.au/fhir/StructureDefinition/response-state", valueCode: item.missingState }] } : item.value === null ? {} : { answer: [typeof item.value === "number" ? { valueDecimal: item.value } : typeof item.value === "boolean" ? { valueBoolean: item.value } : { valueString: item.value }] }) })) });
  for (const observation of input.observations ?? []) add({ resourceType: "Observation", id: observation.id, status: "final", code: { coding: [{ system: MONITOR_CODE_SYSTEM, code: observation.code, display: observation.display }], text: observation.display }, subject: { reference: patientRef }, effectiveDateTime: observation.effectiveAt, performer: [{ reference: practitionerRef }], valueQuantity: { value: observation.value, ...(observation.unit ? { unit: observation.unit } : {}) }, note: [{ text: `Source: ${observation.sourceReference}. Internal factual representation, not an external terminology conformance claim.` }] });
  for (const medication of input.medicationHistory ?? []) add({ resourceType: "MedicationStatement", id: medication.id, status: medication.status, medicationCodeableConcept: { text: medication.medicationText }, subject: { reference: patientRef }, ...(medication.effectiveStart || medication.effectiveEnd ? { effectivePeriod: { ...(medication.effectiveStart ? { start: medication.effectiveStart } : {}), ...(medication.effectiveEnd ? { end: medication.effectiveEnd } : {}) } } : {}), note: [{ text: "Uncoded clinician-recorded medication text. No AMT mapping asserted." }] });
  for (const condition of input.conditions ?? []) add({ resourceType: "Condition", id: condition.id, ...(condition.clinicalStatus ? { clinicalStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-clinical", code: condition.clinicalStatus }] } } : {}), code: { text: condition.clinicianRecordedText }, subject: { reference: patientRef }, recordedDate: condition.recordedAt, recorder: { reference: practitionerRef }, note: [{ text: "Clinician-recorded text only. No SNOMED CT-AU mapping asserted." }] });
  if (input.carePlan) add({ resourceType: "CarePlan", id: input.carePlan.id, status: input.carePlan.status, intent: input.carePlan.intent, title: input.carePlan.title, subject: { reference: patientRef }, author: { reference: practitionerRef }, activity: input.carePlan.activities.map((detail) => ({ detail: { status: "not-started", description: detail } })) });
  if (input.documentReference) add({ resourceType: "DocumentReference", id: input.documentReference.id, status: "current", type: { text: input.documentReference.title }, subject: { reference: patientRef }, date: input.documentReference.createdAt, content: [{ attachment: { contentType: input.documentReference.mediaType, title: input.documentReference.title, hash: hexToBase64(input.documentReference.checksumSha256) } }] });
  if (input.diagnosticReport) add({ resourceType: "DiagnosticReport", id: input.diagnosticReport.id, status: "final", code: { text: input.diagnosticReport.title }, subject: { reference: patientRef }, issued: input.diagnosticReport.issuedAt, performer: [{ reference: practitionerRef }], conclusion: input.diagnosticReport.conclusion, ...(input.diagnosticReport.documentReferenceId ? { presentedForm: [{ url: `DocumentReference/${input.diagnosticReport.documentReferenceId}` }] } : {}) });
  const targets = entries.map(({ resource }) => ({ role: "source", reference: `${resource.resourceType}/${resource.id}` }));
  add({ resourceType: "Provenance", id: `${input.bundleId}-provenance`.slice(0, 64), recorded: input.generatedAt, target: targets, agent: [{ type: { text: "assembler" }, who: { reference: practitionerRef } }], entity: [{ role: "source", what: { display: "Threadline Monitor versioned internal data" } }] });
  return monitorFhirBundleSchema.parse({ resourceType: "Bundle", id: input.bundleId, type: "collection", timestamp: input.generatedAt, meta: { tag: [{ system: MONITOR_CODE_SYSTEM, code: "synthetic" }] }, entry: entries });
}

export function validateMonitorFhirBundle(bundle: unknown) {
  const parsed = monitorFhirBundleSchema.parse(bundle);
  const identities = new Set(parsed.entry.map(({ resource }) => `${resource.resourceType}/${resource.id}`));
  const errors: string[] = [];
  for (const entry of parsed.entry) {
    inspect(entry.resource, (reference) => {
      if (/^(Patient|Practitioner|Questionnaire|DocumentReference)\//.test(reference) && !identities.has(reference)) errors.push(`Unresolved internal reference: ${reference}`);
    });
  }
  const claimsExternalTerminology = parsed.entry.some(({ resource }) => JSON.stringify(resource).includes("http://loinc.org") || JSON.stringify(resource).includes("http://snomed.info/sct"));
  if (claimsExternalTerminology) errors.push("External clinical terminology coding is not authorised by the internal Monitor mapping profile.");
  return { valid: errors.length === 0, errors, fhirVersion: FHIR_R4_VERSION, conformanceClaim: "internal_mapping_only" as const };
}

export interface ParsedMonitorFhirRoundTrip {
  patient: { id: string; identifiers: Array<{ system: string; value: string }> };
  questionnaire: { id: string; canonicalKey: string; version: string; status: string } | null;
  questionnaireResponse: { id: string; questionnaireId: string; authoredAt: string; informantDisplay: string; items: Array<{ linkId: string; value: string | number | boolean | null; missingState?: string }> } | null;
  observations: Array<{ id: string; code: string; effectiveAt: string; value: number; unit?: string; sourceReference: string }>;
  provenance: { id: string; recordedAt: string; targets: string[]; assemblerReference: string };
}

/**
 * Parses only Monitor's bounded synthetic collection profile. It is a test and
 * contract verification utility, not a general FHIR import service.
 */
export function parseMonitorFhirRoundTrip(bundle: unknown): ParsedMonitorFhirRoundTrip {
  const validation = validateMonitorFhirBundle(bundle);
  if (!validation.valid) throw new Error(validation.errors.join(" "));
  const parsed = monitorFhirBundleSchema.parse(bundle);
  const resources = parsed.entry.map(({ resource }) => resource as Record<string, any>);
  const patient = resources.find((resource) => resource.resourceType === "Patient");
  const provenance = resources.find((resource) => resource.resourceType === "Provenance");
  if (!patient || !provenance) throw new Error("Monitor round trip requires Patient and Provenance resources.");
  const questionnaire = resources.find((resource) => resource.resourceType === "Questionnaire");
  const response = resources.find((resource) => resource.resourceType === "QuestionnaireResponse");
  const observations = resources.filter((resource) => resource.resourceType === "Observation");
  const expectedTargets = resources.filter((resource) => resource.resourceType !== "Provenance").map((resource) => `${resource.resourceType}/${resource.id}`);
  const targets = (provenance.target ?? []).map((target: any) => String(target.reference));
  if (expectedTargets.some((target) => !targets.includes(target))) throw new Error("Provenance does not target every source resource.");
  return {
    patient: {
      id: String(patient.id),
      identifiers: (patient.identifier ?? []).map((identifier: any) => ({ system: String(identifier.system), value: String(identifier.value) })),
    },
    questionnaire: questionnaire ? {
      id: String(questionnaire.id),
      canonicalKey: String(questionnaire.name),
      version: String(questionnaire.version),
      status: String(questionnaire.status),
    } : null,
    questionnaireResponse: response ? {
      id: String(response.id),
      questionnaireId: String(response.questionnaire).replace(/^Questionnaire\//, ""),
      authoredAt: String(response.authored),
      informantDisplay: String(response.author?.display ?? ""),
      items: (response.item ?? []).map((item: any) => {
        const missingState = item.extension?.find((extension: any) => extension.url === "https://monitor.threadline.com.au/fhir/StructureDefinition/response-state")?.valueCode;
        const answer = item.answer?.[0];
        const value = answer?.valueDecimal ?? answer?.valueBoolean ?? answer?.valueString ?? null;
        return { linkId: String(item.linkId), value, ...(missingState ? { missingState: String(missingState) } : {}) };
      }),
    } : null,
    observations: observations.map((observation) => ({
      id: String(observation.id),
      code: String(observation.code?.coding?.[0]?.code ?? ""),
      effectiveAt: String(observation.effectiveDateTime),
      value: Number(observation.valueQuantity?.value),
      ...(observation.valueQuantity?.unit ? { unit: String(observation.valueQuantity.unit) } : {}),
      sourceReference: String(observation.note?.[0]?.text ?? "").replace(/^Source: /, "").replace(/\. Internal factual representation, not an external terminology conformance claim\.$/, ""),
    })),
    provenance: {
      id: String(provenance.id),
      recordedAt: String(provenance.recorded),
      targets,
      assemblerReference: String(provenance.agent?.[0]?.who?.reference ?? ""),
    },
  };
}

function inspect(value: unknown, visit: (reference: string) => void) {
  if (Array.isArray(value)) for (const item of value) inspect(item, visit);
  else if (value && typeof value === "object") for (const [key, item] of Object.entries(value)) key === "reference" && typeof item === "string" ? visit(item) : inspect(item, visit);
}

function hexToBase64(value: string) {
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error("Document checksum must be a SHA-256 hexadecimal value.");
  let binary = "";
  for (let index = 0; index < value.length; index += 2) binary += String.fromCharCode(Number.parseInt(value.slice(index, index + 2), 16));
  return btoa(binary);
}
