import type { Patient, ReviewReport } from "../../src/domain/model";
import { createProfessionalReportPdf } from "../../src/domain/professional-report";
export { buildReviewOutputs, createReviewApprovalArtifact, prepareReview } from "../../src/domain/review";

// This alias is loaded only by the local sandbox configuration. It never retrieves
// an artifact from a service. Cached bytes belong to synthetic example reports.
export const examplePdfArtifacts = new Map<string, Uint8Array>();
export async function downloadReviewPdf(report: ReviewReport, patient: Patient, reviewerName: string) {
  if (report.sourceSnapshot.syntheticExample !== true) throw new Error("Only local reports can be downloaded in this sandbox.");
  const key = `${report.id}:${report.version}`;
  const bytes = examplePdfArtifacts.get(key) ?? await createProfessionalReportPdf(report, patient, reviewerName);
  if (report.status === "approved") examplePdfArtifacts.set(key, bytes);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url; link.download = `threadline-example-${report.documentType}-v${report.version}.pdf`; link.click();
  URL.revokeObjectURL(url);
}
