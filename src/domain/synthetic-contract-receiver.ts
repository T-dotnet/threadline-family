import { parseVerifiedEvidencePackage } from "./evidence-package";
import { parseVerifiedMeasurementImport } from "./measurement-import";
import { PartnerRequestGuard, type SignedPartnerRequest } from "./partner-api-security";
import { parseVerifiedStructuredReviewReturn } from "./structured-review-exchange";
import { transferControlSchema } from "./exchange-producers";

type ContractPath = "/contracts/evidence-package/1.0" | "/contracts/measurement-exchange/1.0" | "/contracts/structured-review/1.0" | "/contracts/transfer-control/1.0";

const scopeForPath: Record<ContractPath, string> = {
  "/contracts/evidence-package/1.0": "monitor.evidence.import",
  "/contracts/measurement-exchange/1.0": "monitor.measurement.import",
  "/contracts/structured-review/1.0": "monitor.structured-review.import",
  "/contracts/transfer-control/1.0": "monitor.transfer.control",
};

export interface SyntheticTransferRecord {
  transferId: string;
  contract: "evidence-package" | "measurement-exchange" | "structured-review";
  sourceSystem: string;
  sourceRecordId: string;
  sourceVersion: string;
  subjectExternalId: string;
  subjectNamespace: string;
  bodyHash: string;
  status: "accepted" | "corrected" | "withdrawn";
  supersededBy: string | null;
}

export class SyntheticContractReceiver {
  private readonly transfers = new Map<string, SyntheticTransferRecord>();
  private readonly idempotency = new Map<string, { bodyHash: string; response: ContractResponse }>();

  constructor(
    private readonly guard: PartnerRequestGuard,
    private readonly patient: { externalId: string; namespace: string },
    private readonly supportedInstruments: Set<string>,
  ) {}

  async handle(request: SignedPartnerRequest, now?: Date): Promise<ContractResponse> {
    if (request.method.toUpperCase() !== "POST" || !(request.path in scopeForPath)) return response(404, "unsupported_contract", "The requested contract endpoint is not available.");
    const path = request.path as ContractPath;
    if (request.requiredScope !== scopeForPath[path]) return response(403, "scope_contract_mismatch", "The signed scope does not match the requested contract.");
    const identity = await this.guard.verify(request, now);
    const existing = this.idempotency.get(request.idempotencyKey);
    if (existing) return existing.bodyHash === identity.bodyHash ? { ...existing.response, duplicate: true } : response(409, "idempotency_conflict", "The idempotency key was reused with a different payload.");
    let result: ContractResponse;
    try {
      if (path === "/contracts/evidence-package/1.0") result = await this.receiveEvidence(request.body, identity.bodyHash);
      else if (path === "/contracts/measurement-exchange/1.0") result = await this.receiveMeasurement(request.body, identity.bodyHash);
      else if (path === "/contracts/structured-review/1.0") result = await this.receiveStructuredReview(request.body, identity.bodyHash);
      else result = this.receiveTransferControl(request.body);
    } catch (error) {
      result = response(422, "contract_validation_failed", error instanceof Error ? error.message : "Contract validation failed.");
    }
    this.idempotency.set(request.idempotencyKey, { bodyHash: identity.bodyHash, response: result });
    return result;
  }

  records() { return [...this.transfers.values()]; }

  private assertPatient(subject: { externalId: string; namespace: string }) {
    if (subject.externalId !== this.patient.externalId || subject.namespace !== this.patient.namespace) throw new Error("Subject identity and namespace do not match the selected patient.");
  }

  private register(record: SyntheticTransferRecord) {
    const sourceKey = `${record.contract}:${record.sourceSystem}:${record.sourceRecordId}:${record.sourceVersion}`;
    const duplicate = [...this.transfers.values()].find((value) => `${value.contract}:${value.sourceSystem}:${value.sourceRecordId}:${value.sourceVersion}` === sourceKey);
    if (duplicate) return response(200, "duplicate", "The source version was already accepted.", duplicate.transferId, true);
    this.transfers.set(record.transferId, record);
    return response(202, "accepted", "Synthetic transfer accepted for explicit clinician confirmation.", record.transferId);
  }

  private async receiveEvidence(input: unknown, bodyHash: string) {
    const parsed = await parseVerifiedEvidencePackage(input);
    if (parsed.schemaVersion !== "1.0") throw new Error("The producer endpoint accepts Evidence Package 1.0 only.");
    this.assertPatient(parsed.subject);
    return this.register({ transferId: parsed.packageId, contract: "evidence-package", sourceSystem: parsed.sourceSystem, sourceRecordId: parsed.sourceRecordId, sourceVersion: parsed.sourceVersion, subjectExternalId: parsed.subject.externalId, subjectNamespace: parsed.subject.namespace, bodyHash, status: "accepted", supersededBy: null });
  }

  private async receiveMeasurement(input: unknown, bodyHash: string) {
    const parsed = await parseVerifiedMeasurementImport(input);
    if (parsed.schemaVersion !== "1.0") throw new Error("The producer endpoint accepts Measurement Exchange 1.0 only.");
    this.assertPatient(parsed.subject);
    if (!this.supportedInstruments.has(`${parsed.instrument.key}@${parsed.instrument.version}`)) throw new Error("Instrument identity or version is not supported by the receiving environment.");
    return this.register({ transferId: parsed.exchangeId, contract: "measurement-exchange", sourceSystem: parsed.sourceSystem, sourceRecordId: parsed.sourceRecordId, sourceVersion: parsed.sourceVersion, subjectExternalId: parsed.subject.externalId, subjectNamespace: parsed.subject.namespace, bodyHash, status: "accepted", supersededBy: null });
  }

  private async receiveStructuredReview(input: unknown, bodyHash: string) {
    const parsed = await parseVerifiedStructuredReviewReturn(input);
    this.assertPatient(parsed.subject);
    if (parsed.correction) {
      const target = this.transfers.get(parsed.correction.supersedesReturnId);
      if (!target || target.contract !== "structured-review") throw new Error("Structured review correction target is not present.");
      target.status = "corrected";
      target.supersededBy = parsed.returnId;
    }
    return this.register({ transferId: parsed.returnId, contract: "structured-review", sourceSystem: parsed.sourceSystem, sourceRecordId: parsed.sourceRecordId, sourceVersion: parsed.sourceVersion, subjectExternalId: parsed.subject.externalId, subjectNamespace: parsed.subject.namespace, bodyHash, status: "accepted", supersededBy: null });
  }

  private receiveTransferControl(input: unknown) {
    const control = transferControlSchema.parse(input);
    this.assertPatient(control.subject);
    if (!control.sharingAuthorisation.scope.includes("monitor.transfer.control")) throw new Error("Transfer control authority is missing.");
    const target = this.transfers.get(control.targetTransferId);
    if (!target) throw new Error("Transfer control target is not present.");
    if (control.action === "correct") {
      if (!control.replacementTransferId || !this.transfers.has(control.replacementTransferId)) throw new Error("Correction replacement has not been accepted.");
      target.status = "corrected";
      target.supersededBy = control.replacementTransferId;
    } else {
      target.status = "withdrawn";
    }
    return response(202, control.action === "correct" ? "correction_recorded" : "withdrawal_recorded", "Transfer control was recorded without deleting retained clinical provenance.", control.controlId);
  }
}

export interface ContractResponse { status: number; code: string; message: string; transferId?: string; duplicate: boolean }
function response(status: number, code: string, message: string, transferId?: string, duplicate = false): ContractResponse { return { status, code, message, ...(transferId ? { transferId } : {}), duplicate }; }
