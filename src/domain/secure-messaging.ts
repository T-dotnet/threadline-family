export const SECURE_MESSAGE_LIMITS = {
  pdfBytes: 3 * 1024 * 1024,
  encodedPayloadBytes: 4 * 1024 * 1024,
  messageBytes: 4 * 1024 * 1024 + 64 * 1024,
} as const;

export interface RefI12Input {
  messageIdentifier: string;
  generatedAt: string;
  reportId: string;
  reportVersion: number;
  reportTitle: string;
  patient: { id: string; givenName: string; dateOfBirth: string | null };
  sender: { clinicianName: string; organisationName: string; providerIdentifier: string; messagingAddress: string };
  recipient: { clinicianName: string; organisationName: string; providerIdentifier: string; messagingAddress: string };
  pdfBytes: Uint8Array;
  plainText?: string;
  supersedesReportId?: string | null;
}

export interface BuiltRefI12Message {
  message: string;
  encodedPdf: string;
  validation: { valid: boolean; errors: string[]; pdfBytes: number; encodedPayloadBytes: number; messageBytes: number };
}

export function buildSyntheticRefI12(input: RefI12Input): BuiltRefI12Message {
  const encodedPdf = bytesToBase64(input.pdfBytes);
  const timestamp = hl7Timestamp(input.generatedAt);
  const patientName = `SYNTHETIC^${hl7(input.patient.givenName.toUpperCase())}`;
  const amended = input.supersedesReportId ? `AMENDED^Supersedes ${hl7(input.supersedesReportId)}` : "ORIGINAL^Original report";
  const segments = [
    `MSH|^~\\&|THREADLINE_MONITOR|THREADLINE_SYNTHETIC|SYNTHETIC_TRANSPORT|${hl7(input.recipient.messagingAddress)}|${timestamp}||REF^I12|${hl7(input.messageIdentifier)}|P|2.3.1`,
    `RF1|RP|R|${amended}|${hl7(input.reportId)}||||${timestamp}`,
    `PRD|RP|${hl7(input.recipient.clinicianName)}|${hl7(input.recipient.organisationName)}|||${hl7(input.recipient.providerIdentifier)}^PROVIDER`,
    `PRD|RT|${hl7(input.sender.clinicianName)}|${hl7(input.sender.organisationName)}|||${hl7(input.sender.providerIdentifier)}^PROVIDER`,
    `PID|||${hl7(input.patient.id)}^^^THREADLINE_MONITOR^MR||${patientName}||${input.patient.dateOfBirth ? input.patient.dateOfBirth.replaceAll("-", "") : ""}`,
    "PV1|1|O",
    `OBR|1||${hl7(input.reportId)}|CLINICAL_REVIEW^${hl7(input.reportTitle)}|||${timestamp}||||||||||||||||F`,
    `OBX|1|ED|REPORT_PDF^Clinical review PDF||^application^pdf^Base64^${encodedPdf}||||||F`,
  ];
  if (input.plainText?.trim()) segments.push(`OBX|2|TX|REPORT_TEXT^Clinical review summary||${hl7(input.plainText.trim())}||||||F`);
  const message = `${segments.join("\r")}\r`;
  const validation = validateSyntheticRefI12({ message, pdfBytes: input.pdfBytes.byteLength, encodedPayloadBytes: new TextEncoder().encode(encodedPdf).byteLength });
  return { message, encodedPdf, validation };
}

export function validateSyntheticRefI12(input: { message: string; pdfBytes: number; encodedPayloadBytes: number }) {
  const errors: string[] = [];
  const messageBytes = new TextEncoder().encode(input.message).byteLength;
  const required = ["MSH|", "REF^I12", "RF1|", "PRD|", "PID|", "OBR|", "OBX|1|ED|"];
  for (const token of required) if (!input.message.includes(token)) errors.push(`Missing required ${token.replace("|", "")} content.`);
  if (input.pdfBytes <= 0) errors.push("PDF payload is empty.");
  if (input.pdfBytes > SECURE_MESSAGE_LIMITS.pdfBytes) errors.push("PDF exceeds the conservative synthetic transport limit.");
  if (input.encodedPayloadBytes > SECURE_MESSAGE_LIMITS.encodedPayloadBytes) errors.push("Encoded PDF exceeds the profiled OBX payload limit.");
  if (messageBytes > SECURE_MESSAGE_LIMITS.messageBytes) errors.push("Encoded message exceeds the synthetic message limit.");
  return { valid: errors.length === 0, errors, pdfBytes: input.pdfBytes, encodedPayloadBytes: input.encodedPayloadBytes, messageBytes };
}

export function acknowledgementMeaning(code: string) {
  if (code === "AA") return "The receiving system accepted responsibility for the synthetic message. This does not mean a clinician read or acted on the report.";
  if (code === "AE" || code === "AR") return "The receiving system did not accept the synthetic message. The intended clinician may be unaware of it.";
  return "No acknowledgement has been received. Delivery must not be assumed.";
}

export function buildSyntheticAcknowledgement(input: { acknowledgementIdentifier: string; messageIdentifier: string; code: "AA" | "AE" | "AR"; detail: string; generatedAt: string }) {
  const timestamp = hl7Timestamp(input.generatedAt);
  return [
    `MSH|^~\\&|SYNTHETIC_TRANSPORT|THREADLINE_SYNTHETIC|THREADLINE_MONITOR|THREADLINE_SYNTHETIC|${timestamp}||ACK|${hl7(input.acknowledgementIdentifier)}|P|2.3.1`,
    `MSA|${input.code}|${hl7(input.messageIdentifier)}|${hl7(input.detail)}`,
    "",
  ].join("\r");
}

export function parseSyntheticAcknowledgement(message: string, expectedMessageIdentifier: string) {
  const segments = message.split("\r").filter(Boolean);
  const msh = segments.find((segment) => segment.startsWith("MSH|"));
  const msa = segments.find((segment) => segment.startsWith("MSA|"));
  if (!msh || !msh.includes("|ACK|") || !msa) throw new Error("Synthetic acknowledgement is missing required MSH or MSA content.");
  const fields = msa.split("|");
  if (!(["AA", "AE", "AR"] as string[]).includes(fields[1])) throw new Error("Synthetic acknowledgement code is unsupported.");
  if (fields[2] !== expectedMessageIdentifier) throw new Error("Synthetic acknowledgement does not correlate to the submitted message.");
  return { code: fields[1] as "AA" | "AE" | "AR", messageIdentifier: fields[2], detail: fields[3] ?? "", meaning: acknowledgementMeaning(fields[1]) };
}

export async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  const copied = Uint8Array.from(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copied.buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  return btoa(binary);
}

function hl7(value: string): string {
  return value.replaceAll("\\", "\\E\\").replaceAll("|", "\\F\\").replaceAll("^", "\\S\\").replaceAll("~", "\\R\\").replaceAll("&", "\\T\\").replace(/[\r\n]+/g, " ");
}

function hl7Timestamp(value: string): string {
  return new Date(value).toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
}
