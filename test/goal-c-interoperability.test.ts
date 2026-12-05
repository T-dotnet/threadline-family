// @ts-nocheck
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { produceEvidencePackageV1, produceMeasurementExchangeV1, produceTransferControl } from "../src/domain/exchange-producers";
import { PartnerRequestGuard, signPartnerRequest, type PartnerCredential } from "../src/domain/partner-api-security";
import { SyntheticContractReceiver } from "../src/domain/synthetic-contract-receiver";

const now = new Date("2026-11-27T04:00:00.000Z");
const credential: PartnerCredential = {
  credentialId: "credential-synthetic-001", partnerId: "navigator-synthetic", secret: "synthetic-test-secret-never-production",
  scopes: ["monitor.evidence.import", "monitor.measurement.import", "monitor.structured-review.import", "monitor.transfer.control"], status: "active",
  validFrom: "2026-11-27T00:00:00.000Z", expiresAt: "2026-11-28T00:00:00.000Z", requestsPerMinute: 100,
};
const guard = new PartnerRequestGuard(new Map([[credential.credentialId, credential]]));
const receiver = new SyntheticContractReceiver(guard, { externalId: "patient-priya", namespace: "threadline.monitor.synthetic" }, new Set(["swan@phenx-px121502"]));
let baseUrl = "";
let server: ReturnType<typeof createServer>;

beforeAll(async () => {
  server = createServer(async (request, response) => {
    if (request.headers["x-simulate-interrupt"] === "true") { request.socket.destroy(); return; }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    try {
      const result = await receiver.handle(JSON.parse(Buffer.concat(chunks).toString("utf8")), now);
      response.writeHead(result.status, { "content-type": "application/json" }); response.end(JSON.stringify(result));
    } catch (error) {
      response.writeHead(error?.code === "rate_limited" ? 429 : 401, { "content-type": "application/json" });
      response.end(JSON.stringify({ code: error?.code ?? "request_rejected", message: error instanceof Error ? error.message : "Rejected" }));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});

afterAll(async () => { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); });

describe("Goal C executable producer and receiver contracts", () => {
  it("transfers a produced Evidence Package over an isolated HTTP boundary", async () => {
    const body = await evidencePackage();
    const signed = await signedRequest("/contracts/evidence-package/1.0", "monitor.evidence.import", body, "evidence-1");
    const result = await post(signed);
    expect(result).toMatchObject({ status: 202, code: "accepted", duplicate: false, transferId: body.packageId });
  });

  it("returns the accepted transfer for an idempotent retry and blocks nonce replay", async () => {
    const body = await evidencePackage({ packageId: "7a2accd8-5f29-48f8-9fea-70b194637daf", sourceVersion: "2" });
    const first = await signedRequest("/contracts/evidence-package/1.0", "monitor.evidence.import", body, "evidence-2");
    expect((await post(first)).status).toBe(202);
    const retry = await signedRequest("/contracts/evidence-package/1.0", "monitor.evidence.import", body, "evidence-2");
    expect(await post(retry)).toMatchObject({ status: 202, duplicate: true });
    const replay = await post(retry);
    expect(replay).toMatchObject({ code: "replay_detected" });
  });

  it("rejects patient mismatch, unsupported instrument versions, missing authority and invalid payloads", async () => {
    const mismatch = await evidencePackage({ packageId: "0beedbf0-ecae-45cb-9b7b-1ca922b84a54", sourceVersion: "3", subject: { externalId: "another-patient", namespace: "threadline.monitor.synthetic" } });
    expect(await post(await signedRequest("/contracts/evidence-package/1.0", "monitor.evidence.import", mismatch, "mismatch"))).toMatchObject({ status: 422, code: "contract_validation_failed" });
    const measurement = await measurementExchange("unsupported-version");
    expect(await post(await signedRequest("/contracts/measurement-exchange/1.0", "monitor.measurement.import", measurement, "unsupported"))).toMatchObject({ status: 422 });
    const noAuthority = { ...(await evidencePackage({ packageId: "3f33fd66-aa51-47b4-a2fb-6d6a4a5b5cf1", sourceVersion: "4" })), sharingAuthorisation: { reference: "wrong", grantedAt: now.toISOString(), grantedByRole: "parent", scope: ["another.scope"] } };
    expect(await post(await signedRequest("/contracts/evidence-package/1.0", "monitor.evidence.import", noAuthority, "no-authority"))).toMatchObject({ status: 422 });
    expect(await post(await signedRequest("/contracts/evidence-package/1.0", "monitor.evidence.import", { schemaVersion: "2.0" }, "invalid"))).toMatchObject({ status: 422 });
  });

  it("rejects expired credentials and scope tampering", async () => {
    const expired = { ...credential, credentialId: "expired", expiresAt: "2026-11-27T03:00:00.000Z" };
    const expiredGuard = new PartnerRequestGuard(new Map([[expired.credentialId, expired]]));
    const expiredReceiver = new SyntheticContractReceiver(expiredGuard, { externalId: "patient-priya", namespace: "threadline.monitor.synthetic" }, new Set());
    const body = await evidencePackage({ packageId: "83788e1f-738d-4dd2-86a7-c2441a02e980", sourceVersion: "5" });
    const request = await signPartnerRequest(expired, descriptor("/contracts/evidence-package/1.0", "monitor.evidence.import", body, "expired"));
    await expect(expiredReceiver.handle(request, now)).rejects.toMatchObject({ code: "expired_credential" });
    const wrongScope = await signedRequest("/contracts/evidence-package/1.0", "monitor.measurement.import", body, "wrong-scope");
    expect(await post(wrongScope)).toMatchObject({ status: 403, code: "scope_contract_mismatch" });
  });

  it("keeps an interrupted transfer out of the receiver ledger", async () => {
    const before = receiver.records().length;
    const body = await evidencePackage({ packageId: "042bd2c6-34e7-4ef5-a18e-8d125bb5289f", sourceVersion: "6" });
    const signed = await signedRequest("/contracts/evidence-package/1.0", "monitor.evidence.import", body, "interrupted");
    await expect(fetch(baseUrl, { method: "POST", headers: { "content-type": "application/json", "x-simulate-interrupt": "true" }, body: JSON.stringify(signed) })).rejects.toThrow();
    expect(receiver.records()).toHaveLength(before);
  });

  it("records a withdrawal without deleting the accepted source record", async () => {
    const original = await measurementExchange("phenx-px121502", "7d753c78-dda8-4736-a514-32499f0c6031", "1");
    expect((await post(await signedRequest("/contracts/measurement-exchange/1.0", "monitor.measurement.import", original, "measurement-1"))).status).toBe(202);
    const control = produceTransferControl({ sourceSystem: "threadline.snap5.synthetic", sourceRecordId: "swan-control", sourceVersion: "1", targetContract: "measurement-exchange", action: "withdraw", targetTransferId: original.exchangeId, reason: "Synthetic source authority withdrawn", effectiveAt: now.toISOString(), subject: original.subject, sharingAuthorisation: { reference: "control-authority", grantedAt: now.toISOString(), grantedByRole: "parent", scope: ["monitor.transfer.control"] } });
    expect(await post(await signedRequest("/contracts/transfer-control/1.0", "monitor.transfer.control", control, "withdrawal-1"))).toMatchObject({ status: 202, code: "withdrawal_recorded" });
    expect(receiver.records().find((record) => record.transferId === original.exchangeId)?.status).toBe("withdrawn");
  });
});

function descriptor(path: string, requiredScope: string, body: unknown, idempotencyKey: string) { return { method: "POST", path, timestamp: now.toISOString(), nonce: crypto.randomUUID(), idempotencyKey, requiredScope, body }; }
function signedRequest(path: string, scope: string, body: unknown, key: string) { return signPartnerRequest(credential, descriptor(path, scope, body, key)); }
async function post(body: unknown) { const response = await fetch(baseUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return { status: response.status, ...(await response.json()) }; }

async function evidencePackage(overrides: Record<string, unknown> = {}) {
  return produceEvidencePackageV1({ packageId: "8393cd52-8c22-44a1-bcb2-e90dd3d70e56", sourceSystem: "threadline.navigator.synthetic", sourceRecordId: "priya-evidence", sourceVersion: "1", exportedAt: now.toISOString(), subject: { externalId: "patient-priya", namespace: "threadline.monitor.synthetic" }, sharingAuthorisation: { reference: "synthetic-authority", grantedAt: now.toISOString(), grantedByRole: "parent", scope: ["monitor.evidence.import"] }, sealedAt: now.toISOString(), sealVersion: 1, items: [{ sourceItemId: "perspective-1", sourceVersion: "1", category: "perspective", status: "final", recordedAt: now.toISOString(), informant: { role: "parent", sourceId: "synthetic-parent", displayLabel: "Parent" }, provenance: "manual_entry", collectedState: "answered", verification: "reported", payload: { summary: "Synthetic parent perspective" } }], ...overrides } as never);
}

async function measurementExchange(version: string, exchangeId = "32c625ef-39d0-49ef-a9da-71b45df9c6d2", sourceVersion = "1") {
  return produceMeasurementExchangeV1({ exchangeId, sourceSystem: "threadline.snap5.synthetic", sourceRecordId: "priya-swan", sourceVersion, exportedAt: now.toISOString(), submittedAt: now.toISOString(), measuredAt: now.toISOString(), subject: { externalId: "patient-priya", namespace: "threadline.monitor.synthetic" }, sharingAuthorisation: { reference: "synthetic-authority", grantedAt: now.toISOString(), grantedByRole: "parent", scope: ["monitor.measurement.import"] }, instrument: { key: "swan", version, displayName: "SWAN Rating Scale", definitionHash: "a".repeat(64) }, informant: { role: "parent", sourceId: "synthetic-parent", displayLabel: "Parent" }, scoring: { methodologyKey: "swan-domain-mean", methodologyVersion: "1", calculatedAt: now.toISOString(), values: { inattention: 0.5 }, answeredCounts: { inattention: 1 }, missingAsZero: false, calculationProvenance: { synthetic: true, clinicalInterpretation: false } }, responses: [{ itemKey: "synthetic-item", state: "answered", rawValue: 1 }] });
}
