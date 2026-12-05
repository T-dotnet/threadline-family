import { describe, expect, it } from "vitest";
import { acknowledgementMeaning, buildSyntheticAcknowledgement, buildSyntheticRefI12, parseSyntheticAcknowledgement, SECURE_MESSAGE_LIMITS, validateSyntheticRefI12 } from "../src/domain/secure-messaging";

const input = {
  messageIdentifier: "SYNTH-MSG-001",
  generatedAt: "2026-11-26T08:00:00.000Z",
  reportId: "report-001",
  reportVersion: 2,
  reportTitle: "Clinical review report",
  patient: { id: "synthetic-priya", givenName: "Priya", dateOfBirth: "2015-06-18" },
  sender: { clinicianName: "Synthetic Clinician", organisationName: "Threadline Synthetic", providerIdentifier: "SENDER001", messagingAddress: "MONITOR1" },
  recipient: { clinicianName: "Dr Alex Rivers", organisationName: "Harbour Child Health", providerIdentifier: "SYNTH-PROV-001", messagingAddress: "SYNTH001" },
  pdfBytes: new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]),
  plainText: "Synthetic report summary only.",
  supersedesReportId: "report-000",
};

describe("synthetic REF I12 generation", () => {
  it("generates the required envelope with an encoded PDF and amendment lineage", () => {
    const result = buildSyntheticRefI12(input);
    expect(result.validation.valid).toBe(true);
    expect(result.message).toContain("REF^I12");
    expect(result.message).toContain("OBX|1|ED|REPORT_PDF");
    expect(result.message).toContain("AMENDED^Supersedes report-000");
    expect(result.message).toContain(result.encodedPdf);
  });

  it("escapes field separators and line breaks", () => {
    const result = buildSyntheticRefI12({ ...input, reportTitle: "Review | private\nline" });
    expect(result.message).toContain("Review \\F\\ private line");
  });

  it("fails conservative payload and overall size limits", () => {
    const tooLarge = validateSyntheticRefI12({ message: `MSH|^~\\&|${"x".repeat(SECURE_MESSAGE_LIMITS.messageBytes)}`, pdfBytes: SECURE_MESSAGE_LIMITS.pdfBytes + 1, encodedPayloadBytes: SECURE_MESSAGE_LIMITS.encodedPayloadBytes + 1 });
    expect(tooLarge.valid).toBe(false);
    expect(tooLarge.errors).toEqual(expect.arrayContaining([
      "PDF exceeds the conservative synthetic transport limit.",
      "Encoded PDF exceeds the profiled OBX payload limit.",
      "Encoded message exceeds the synthetic message limit.",
    ]));
  });

  it("does not equate positive acknowledgement with reading or action", () => {
    expect(acknowledgementMeaning("AA")).toContain("does not mean a clinician read or acted");
    expect(acknowledgementMeaning("AE")).toContain("may be unaware");
    expect(acknowledgementMeaning("missing")).toContain("must not be assumed");
  });

  it("builds and correlates positive and negative synthetic acknowledgements", () => {
    const positive = buildSyntheticAcknowledgement({ acknowledgementIdentifier: "ACK-1", messageIdentifier: "MSG-1", code: "AA", detail: "Imported synthetically", generatedAt: "2026-11-27T05:00:00.000Z" });
    expect(parseSyntheticAcknowledgement(positive, "MSG-1")).toMatchObject({ code: "AA", messageIdentifier: "MSG-1" });
    const negative = buildSyntheticAcknowledgement({ acknowledgementIdentifier: "ACK-2", messageIdentifier: "MSG-2", code: "AE", detail: "Synthetic import failed", generatedAt: "2026-11-27T05:01:00.000Z" });
    expect(parseSyntheticAcknowledgement(negative, "MSG-2").meaning).toContain("may be unaware");
    expect(() => parseSyntheticAcknowledgement(positive, "MSG-OTHER")).toThrow("correlate");
  });
});
