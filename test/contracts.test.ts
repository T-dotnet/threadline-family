import { describe, expect, it } from "vitest";
import { evidencePackageSchema } from "../src/domain/evidence-package";
import { syntheticSnap5Exchange } from "../src/data/import-fixtures";
import { syntheticNavigatorEvidencePackage } from "../src/data/import-fixtures";
import { parseVerifiedMeasurementImport, previewMeasurementMatch } from "../src/domain/measurement-import";
import { evidencePackageCoverage, parseVerifiedEvidencePackage } from "../src/domain/evidence-package";

const validPackage = {
  schemaVersion: "0.1",
  packageId: "6f865b5a-491b-49f0-90e2-0dd43f8f12ad",
  sourceSystem: "threadline.synthetic.fixture",
  sourceRecordId: "priya-v1",
  sourceVersion: "1",
  exportedAt: "2026-11-26T00:00:00.000Z",
  subject: { externalId: "synthetic-priya", namespace: "threadline.synthetic" },
  consent: { reference: "synthetic-consent", scope: ["evidence.import"] },
  manifest: { algorithm: "sha256", checksum: "a".repeat(64) },
  items: [
    {
      sourceItemId: "observation-1",
      sourceVersion: "1",
      type: "observation",
      observedAt: "2026-11-24T00:00:00.000Z",
      recordedAt: "2026-11-24T10:00:00.000Z",
      reporter: { role: "parent" },
      collectedState: "answered",
      verification: "reported",
      payload: { text: "Synthetic observation" },
    },
  ],
};

describe("Evidence Package v0.1", () => {
  it("accepts a versioned synthetic package", () => {
    expect(evidencePackageSchema.parse(validPackage).items).toHaveLength(1);
  });

  it("distinguishes not collected from numeric zero", () => {
    const result = evidencePackageSchema.parse({
      ...validPackage,
      items: [{ ...validPackage.items[0], collectedState: "not_collected", payload: {} }],
    });
    expect(result.items[0].collectedState).toBe("not_collected");
    expect(result.items[0].payload).not.toHaveProperty("value");
  });

  it("rejects unsupported schema versions", () => {
    expect(() => evidencePackageSchema.parse({ ...validPackage, schemaVersion: "1.0" })).toThrow();
  });
});

describe("Measurement Exchange v1.0", () => {
  it("preserves source identity, dates, informant and scoring provenance", async () => {
    const parsed = await parseVerifiedMeasurementImport(syntheticSnap5Exchange);
    expect(parsed.schemaVersion).toBe("1.0");
    if (parsed.schemaVersion !== "1.0") throw new Error("unexpected legacy contract");
    expect(parsed.instrument).toMatchObject({ key: "swan", version: "phenx-px121502" });
    expect(parsed.informant.role).toBe("parent");
    expect(parsed.scoring.missingAsZero).toBe(false);
    expect(parsed.measuredAt).toBe("2026-11-20T09:00:00.000Z");
  });

  it("requires explicit Monitor sharing scope", async () => {
    const input = { ...syntheticSnap5Exchange, sharingAuthorisation: { ...syntheticSnap5Exchange.sharingAuthorisation, scope: ["another.scope"] } };
    await expect(parseVerifiedMeasurementImport(input)).rejects.toThrow("sharing authorisation");
  });

  it("previews an exact patient match without fuzzy identity inference", async () => {
    const parsed = await parseVerifiedMeasurementImport(syntheticSnap5Exchange);
    expect(previewMeasurementMatch(parsed, "patient-priya")).toMatchObject({ exact: true, method: "external_id_and_namespace" });
    expect(previewMeasurementMatch(parsed, "another-patient").exact).toBe(false);
  });
});

describe("Evidence Package v1.0", () => {
  it("validates a sealed comprehensive synthetic package", async () => {
    const parsed = await parseVerifiedEvidencePackage(syntheticNavigatorEvidencePackage);
    expect(parsed.schemaVersion).toBe("1.0");
    const coverage = evidencePackageCoverage(parsed);
    expect(coverage.categories).toEqual(expect.arrayContaining(["developmental_clinical_background", "perspective", "historical_measurement", "candidate_goal", "document_metadata", "outstanding_information"]));
    expect(coverage.outstanding).toBe(1);
  });

  it("preserves separate parent, teacher and child perspectives", async () => {
    const parsed = await parseVerifiedEvidencePackage(syntheticNavigatorEvidencePackage);
    if (parsed.schemaVersion !== "1.0") throw new Error("unexpected legacy package");
    const roles = parsed.items.filter((item) => item.category === "perspective").map((item) => item.informant.role);
    expect(roles).toEqual(["parent", "teacher", "child"]);
  });

  it("does not represent candidate priorities as confirmed clinical goals", async () => {
    const parsed = await parseVerifiedEvidencePackage(syntheticNavigatorEvidencePackage);
    if (parsed.schemaVersion !== "1.0") throw new Error("unexpected legacy package");
    const goal = parsed.items.find((item) => item.category === "candidate_goal");
    expect(goal?.payload.confirmedClinicalGoal).toBe(false);
  });

  it("requires explicit Monitor evidence sharing scope", async () => {
    const input = { ...syntheticNavigatorEvidencePackage, sharingAuthorisation: { ...syntheticNavigatorEvidencePackage.sharingAuthorisation, scope: ["another.scope"] } };
    await expect(parseVerifiedEvidencePackage(input)).rejects.toThrow("sharing authorisation");
  });
});
