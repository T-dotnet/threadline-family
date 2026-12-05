import type { Patient, ReviewReport } from "./model";
import { displayDate } from "./longitudinal";
import { supabase } from "../lib/supabase";
import { selectAudienceContent, validateReportForApproval } from "./report-content-selection";

type PdfPage = any;
type PdfFont = any;
type PdfImage = any;
type ReportContent = Record<string, any>;

const A4: [number, number] = [595.28, 841.89];
const GREEN = [0.063, 0.522, 0.376] as const;
const INK = [0.11, 0.16, 0.19] as const;
const MUTED = [0.36, 0.4, 0.43] as const;
const PALE = [0.94, 0.98, 0.96] as const;
const DIVIDER = [0.84, 0.88, 0.86] as const;
export { REPORT_RENDERER_VERSION } from "./report-constants";

export async function downloadProfessionalReportPdf(report: ReviewReport, patient: Patient, reviewerName: string): Promise<void> {
  let bytes: Uint8Array;
  if (report.status === "approved") {
    if (!supabase) throw new Error("Approved report storage is unavailable.");
    const { data, error } = await supabase.rpc("get_approved_report_artifact", { p_report_id: report.id });
    if (error) throw error;
    const artifact = data as { available?: boolean; pdfBase64?: string | null; rendererVersion?: string | null };
    if (!artifact.available || !artifact.pdfBase64) throw new Error(`The exact approved PDF artifact is not available. The preserved report content will not be silently regenerated with renderer ${artifact.rendererVersion ?? "unknown"}. Create and approve an amendment to bind a current artifact.`);
    bytes = base64ToBytes(artifact.pdfBase64);
  } else bytes = await createProfessionalReportPdf(report, patient, reviewerName);
  downloadBytes(bytes, `threadline-${report.documentType.replaceAll("_", "-")}-v${report.version}.pdf`);
}

export async function createApprovedReportPdfBase64(report: ReviewReport, patient: Patient, approverName: string): Promise<string> {
  const approved = { ...report, status: "approved" as const, approvedBy: report.approvedBy ?? report.reviewerId, approvedAt: report.approvedAt ?? new Date().toISOString() };
  return bytesToBase64(await createProfessionalReportPdf(approved, patient, approverName));
}

function downloadBytes(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export async function createProfessionalReportPdf(report: ReviewReport, patient: Patient, reviewerName: string): Promise<Uint8Array> {
  const { PDFDocument, rgb, degrees } = await import("pdf-lib");
  const fontkit = (await import("@pdf-lib/fontkit")).default;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Threadline ${report.title}`);
  pdf.setSubject("Synthetic Threadline evaluation report");
  pdf.setAuthor("Threadline");
  pdf.setCreator("Threadline professional reporting");
  pdf.setProducer("Threadline");
  pdf.setCreationDate(new Date(report.createdAt));
  pdf.setModificationDate(new Date(report.approvedAt ?? report.createdAt));
  const [bodyBytes, semiboldBytes, headingBytes, logoBytes] = await Promise.all([
    fetchBytes("/fonts/reports/funnel-sans-latin-400-normal.ttf"),
    fetchBytes("/fonts/reports/funnel-sans-latin-600-normal.ttf"),
    fetchBytes("/fonts/reports/fraunces-latin-300-normal.ttf"),
    fetchBytes("/logo/threadline-logo.png"),
  ]);
  const fonts = { body: await pdf.embedFont(bodyBytes, { subset: true }), semibold: await pdf.embedFont(semiboldBytes, { subset: true }), heading: await pdf.embedFont(headingBytes, { subset: true }) };
  const logo = await pdf.embedPng(logoBytes);
  const doc = new ReportWriter(pdf, fonts, logo, report, patient, reviewerName, rgb, degrees);
  const content = selectAudienceContent(report.documentType, report.content as ReportContent);
  const missing = validateReportForApproval(report.documentType, report.content as ReportContent);
  if (report.status === "approved" && missing.length) throw new Error(`Required report information is missing: ${missing.join(", ")}`);
  if (report.documentType === "family_summary") renderFamily(doc, content);
  else if (report.documentType === "primary_care_update") renderGpProgress(doc, content);
  else if (report.documentType === "discharge_summary") renderTransferSummary(doc, content);
  else if (report.documentType === "school_monitoring_summary") renderSchoolSummary(doc, content);
  else renderClinical(doc, content);
  doc.finish();
  return pdf.save({ useObjectStreams: false, addDefaultPage: false });
}

class ReportWriter {
  page!: PdfPage;
  y = 0;
  pageNumber = 0;
  readonly margin = 48;
  readonly width = A4[0] - 96;
  constructor(readonly pdf: any, readonly fonts: { body: PdfFont; semibold: PdfFont; heading: PdfFont }, readonly logo: PdfImage, readonly report: ReviewReport, readonly patient: Patient, readonly reviewerName: string, readonly rgb: (...values: number[]) => any, readonly degrees: (angle: number) => any) { this.newPage(false); }

  color(values: readonly number[]) { return this.rgb(values[0], values[1], values[2]); }
  newPage(running = true) {
    this.page = this.pdf.addPage(A4);
    this.pageNumber += 1;
    this.y = running ? A4[1] - 103 : A4[1] - 49;
  }
  drawRunningHeader(page: PdfPage) {
    const top = A4[1] - 49;
    page.drawImage(this.logo, { x: this.margin, y: top - 19, width: 106, height: 25 });
    page.drawText(reportTypeLabel(this.report), { x: A4[0] - this.margin - 180, y: top - 7, size: 7.5, font: this.fonts.semibold, color: this.color(MUTED) });
    page.drawLine({ start: { x: this.margin, y: top - 38 }, end: { x: A4[0] - this.margin, y: top - 38 }, thickness: 0.6, color: this.color(DIVIDER) });
  }
  drawFooter(page: PdfPage, pageNumber: number, totalPages: number) {
    const status = this.report.status === "approved" ? `Approved ${displayDate(this.report.approvedAt ?? "")}` : "Draft for review";
    page.drawLine({ start: { x: this.margin, y: 46 }, end: { x: A4[0] - this.margin, y: 46 }, thickness: 0.5, color: this.color(DIVIDER) });
    const footerParts = ["Private expert evaluation", status, `Version ${this.report.version}`];
    let footerX = this.margin;
    for (const [index, part] of footerParts.entries()) {
      const text = index === 0 ? part : ` | ${part}`;
      page.drawText(text, { x: footerX, y: 29, size: 7, font: this.fonts.body, color: this.color(MUTED) });
      footerX += this.fonts.body.widthOfTextAtSize(text, 7);
    }
    const pageText = `Page ${pageNumber} of ${totalPages}`;
    page.drawText(pageText, { x: A4[0] - this.margin - this.fonts.body.widthOfTextAtSize(pageText, 7), y: 29, size: 7, font: this.fonts.body, color: this.color(MUTED) });
  }
  finish() {
    const pages = this.pdf.getPages();
    pages.forEach((page: PdfPage, index: number) => {
      if (index > 0) this.drawRunningHeader(page);
      if (this.report.status === "draft") page.drawText("DRAFT", { x: 172, y: 360, size: 72, font: this.fonts.semibold, color: this.rgb(0.9, 0.93, 0.92), rotate: this.degrees(35), opacity: 0.42 });
      this.drawFooter(page, index + 1, pages.length);
    });
  }
  ensure(height: number) { if (this.y - height < 65) this.newPage(); }
  rule() { this.page.drawLine({ start: { x: this.margin, y: this.y }, end: { x: A4[0] - this.margin, y: this.y }, thickness: 0.6, color: this.color(DIVIDER) }); }
  text(value: unknown, options: { size?: number; font?: PdfFont; color?: readonly number[]; width?: number; x?: number; leading?: number; gap?: number } = {}) {
    const clean = plain(value);
    if (!clean) return;
    const size = options.size ?? 9;
    const font = options.font ?? this.fonts.body;
    const width = options.width ?? this.width;
    const x = options.x ?? this.margin;
    const leading = options.leading ?? size + 4;
    const lines = wrap(clean, font, size, width);
    for (const line of lines) {
      this.ensure(leading + 2);
      this.page.drawText(line, { x, y: this.y, size, font, color: this.color(options.color ?? INK) });
      this.y -= leading;
    }
    this.y -= options.gap ?? 0;
  }
  title(value: string, subtitle?: string) {
    this.page.drawImage(this.logo, { x: this.margin, y: this.y - 28, width: 139, height: 33 });
    const label = reportTypeLabel(this.report);
    this.page.drawText(label, { x: A4[0] - this.margin - this.fonts.semibold.widthOfTextAtSize(label, 7.5), y: this.y - 9, size: 7.5, font: this.fonts.semibold, color: this.color(GREEN) });
    this.y -= 67;
    this.text(value, { size: 28, font: this.fonts.heading, leading: 32, color: INK });
    if (subtitle) this.text(subtitle, { size: 10, color: MUTED, gap: 8 });
    this.rule(); this.y -= 18;
  }
  section(title: string, values: unknown[] = []) {
    const present = values.map(plain).filter(Boolean);
    if (!present.length) return;
    const bodyLines = present.reduce((count, value) => count + wrap(value, this.fonts.body, 9, this.width).length, 0);
    const estimatedHeight = 29 + bodyLines * 13 + present.length * 5;
    if (estimatedHeight <= 650) this.ensure(estimatedHeight);
    else this.ensure(52);
    this.y -= 7;
    this.text(title, { size: 15, font: this.fonts.heading, color: GREEN, leading: 19, gap: 3 });
    for (const value of present) this.text(value, { gap: 5 });
  }
  callout(title: string, values: unknown[]) {
    const present = values.map(plain).filter(Boolean);
    if (!present.length) return;
    const lines = present.flatMap((value) => wrap(value, this.fonts.body, 9, this.width - 28));
    const height = 34 + lines.length * 13;
    this.ensure(height + 12);
    this.page.drawRectangle({ x: this.margin, y: this.y - height + 9, width: this.width, height, color: this.color(PALE), borderColor: this.color(DIVIDER), borderWidth: 0.5 });
    this.page.drawText(title, { x: this.margin + 14, y: this.y - 11, size: 9, font: this.fonts.semibold, color: this.color(GREEN) });
    let lineY = this.y - 30;
    for (const line of lines) { this.page.drawText(line, { x: this.margin + 14, y: lineY, size: 9, font: this.fonts.body, color: this.color(INK) }); lineY -= 13; }
    this.y -= height + 9;
  }
  keyValue(items: Array<[string, unknown]>) {
    const active = items.filter(([, value]) => plain(value));
    if (!active.length) return;
    this.ensure(active.length * 25 + 12);
    for (const [label, value] of active) {
      this.page.drawText(label.toUpperCase(), { x: this.margin, y: this.y, size: 6.5, font: this.fonts.semibold, color: this.color(MUTED) });
      this.text(value, { x: this.margin + 118, width: this.width - 118, size: 8.5, leading: 11, gap: 5 });
    }
    this.y -= 4;
  }
  summaryTiles(items: Array<{ label: string; value: string; detail: string }>) {
    const active = items.filter((item) => plain(item.value));
    if (!active.length) return;
    const gap = 10;
    const width = (this.width - gap * (active.length - 1)) / active.length;
    const wrapped = active.map((item) => ({ ...item, lines: wrap(item.detail, this.fonts.body, 7.2, width - 20) }));
    const height = Math.max(...wrapped.map((item) => 55 + item.lines.length * 10));
    this.ensure(height + 18);
    wrapped.forEach((item, index) => {
      const x = this.margin + index * (width + gap);
      this.page.drawRectangle({ x, y: this.y - height, width, height, color: this.color(PALE), borderColor: this.color(DIVIDER), borderWidth: 0.5 });
      this.page.drawText(item.label.toUpperCase(), { x: x + 10, y: this.y - 16, size: 6.2, font: this.fonts.semibold, color: this.color(MUTED) });
      this.page.drawText(item.value, { x: x + 10, y: this.y - 35, size: 13, font: this.fonts.semibold, color: this.color(GREEN) });
      item.lines.forEach((line, lineIndex) => this.page.drawText(line, { x: x + 10, y: this.y - 51 - lineIndex * 10, size: 7.2, font: this.fonts.body, color: this.color(INK) }));
    });
    this.y -= height + 12;
  }
}

function renderClinical(doc: ReportWriter, content: ReportContent) {
  const data = record(content.reportData);
  const measurements = array(data.measurements);
  const medication = array(data.medicationHistory);
  const physical = array(data.physicalHealth);
  const tolerability = array(data.tolerability);
  doc.title("Clinical Review Report", `${doc.patient.givenName} | Age ${doc.patient.age}`);
  if (doc.report.supersedesId) doc.callout("Amended report", [`Version ${doc.report.version} supersedes an earlier approved report. The earlier version remains retained in the audit record.`]);
  doc.keyValue([
    ["Review date", formatDate(data.reviewDate)], ["Review type", human(content.reviewType)], ["Reviewing clinician", data.roles?.reviewingClinician?.name || doc.reviewerName],
    ["Author", data.roles?.author?.name || data.roles?.reviewingClinician?.name || doc.reviewerName], ["Approver", doc.report.status === "approved" ? doc.reviewerName : "Awaiting approval"], ["Approval time", doc.report.status === "approved" ? formatDate(doc.report.approvedAt) : ""], ["Report version", String(doc.report.version)],
  ]);
  const sections = record(content.sections);
  doc.text("Progress at a glance", { size: 15, font: doc.fonts.heading, color: GREEN, leading: 19, gap: 5 });
  doc.summaryTiles(progressAtGlance(measurements));
  const currentTreatment = currentMedicationSummary(medication);
  const latestPhysical = physical.at(-1);
  const latestConcern = tolerability.filter((item) => plain(item.severity) && plain(item.severity) !== "none").at(-1);
  doc.keyValue([
    ["Current treatment", currentTreatment],
    ["Latest concerns", latestConcern ? `${human(latestConcern.symptom)} reported as ${human(latestConcern.severity)} by ${human(latestConcern.informant)}` : "No current tolerability concern recorded"],
    ["Physical", latestPhysical ? `${formatDate(latestPhysical.observedOn)} | ${numberUnit(latestPhysical.heightCm, "cm")} | ${numberUnit(latestPhysical.weightKg, "kg")} | ${bloodPressure(latestPhysical)}` : "No physical health record available"],
    ["Outstanding", array(content.missingInformation)[0] || "No outstanding information recorded"],
  ]);
  doc.callout("Decisions at this review", [sections.findings?.decisions, sections.actions?.actions, data.nextReviewDate ? `Next review: ${formatDate(data.nextReviewDate)}` : "", doc.report.status === "approved" ? `Approved by ${doc.reviewerName}` : "Awaiting clinician approval"]);

  if (measurements.length) {
    doc.newPage();
    doc.section("Longitudinal measurement record", ["Parent, teacher, child and clinician contributions remain distinct. Only compatible instrument and scoring versions are connected."]);
    drawMeasurementCharts(doc, measurements, medication);
    drawCgiTable(doc, measurements);
    drawWfirsDomainSummary(doc, measurements);
    const singleObservations = buildReportMeasurementSeries(measurements).filter((series) => series.points.length === 1).slice(0, 6);
    if (singleObservations.length) doc.keyValue(singleObservations.filter((series) => !series.instrumentKey.toLowerCase().startsWith("cgi")).map((series) => [formatDate(series.points[0].date), `${plainMeasurementLabel(series)}: ${formatScore(series, series.points[0].value)}`]));
  }

  const interventions = array(data.interventionHistory);
  if (medication.length || interventions.length || tolerability.length) {
    doc.section("Treatment and tolerability", ["Recorded treatment, intervention and tolerability history. No treatment recommendation is generated."]);
    if (medication.length) doc.keyValue(medication.slice(-8).map((item) => [formatDate(item.occurredOn), `${medicationDisplayName(item)}: ${human(item.eventType).toLowerCase()}${item.doseValue == null ? "" : `, ${item.doseValue} ${plain(item.doseUnit)}`}${plain(item.schedule) ? `, ${plain(item.schedule)}` : ""}`]));
    if (interventions.length) doc.keyValue(interventions.map((item) => [formatDate(item.occurredOn), `${plain(item.title)}. ${plain(item.detail)}`]));
    if (tolerability.length) drawTolerabilityMatrix(doc, tolerability);
  }

  const sleep=array(data.sleepObservations);
  const sleepDiary=array(data.sleepDiary);
  if(sleep.length||sleepDiary.length) doc.section("Sleep record",[
    "Sleep entries are presented as reported. No diagnosis, medication attribution, threshold or treatment recommendation is generated.",
    ...sleep.map((item)=>`${formatDate(item.observedOn)}: ${sleepObservationLevel(item)}`),
    sleepDiary.length?`${sleepDiary.filter((item)=>item.responseState==="answered").length} answered diary nights and ${sleepDiary.filter((item)=>item.responseState!=="answered").length} explicit missing-response nights are retained. Missing values were not imputed.`:"",
  ]);

  const childContributions=array(data.childContributions);
  if(childContributions.length) doc.section("Child perspective",[
    "Child contributions remain distinct from adult reports and were included only within the recorded sharing and participation scope.",
    ...childContributions.map((item)=>`${formatDate(item.observedOn)}: ${human(item.category)}. ${plain(item.displayValue||item.responseValue?.text||item.responseValue?.rating)}`),
  ]);

  const clinicalInformation=array(data.clinicalInformation);
  if(clinicalInformation.length) doc.section("Clinician-recorded clinical information",[
    "Factual history and review-completion records only. Monitor does not diagnose, prescribe or recommend treatment.",
    ...clinicalInformation.map((item)=>`${formatDate(item.observedOn)}: ${plain(item.title)} (${human(item.status)})${plain(item.setting)?`, ${plain(item.setting)}`:""}.${plain(item.detail)?` ${plain(item.detail)}`:""}`),
  ]);

  if (physical.length) {
    if (doc.y < 500) doc.newPage(); else doc.y -= 14;
    doc.section("Physical health and growth", ["Measurements are presented as recorded. Raw height and weight trends are descriptive. Reference curves and centiles are withheld unless an authoritative server-controlled calculation and provenance record is available. Blood pressure and heart rate are not automatically interpreted."]);
    const firstMedicationStart=medication.filter((item)=>item.eventType==="started").sort((left,right)=>plain(left.occurredOn).localeCompare(plain(right.occurredOn)))[0]?.occurredOn;
    physicalTable(doc, physical,plain(firstMedicationStart));
    drawPhysicalTrendChart(doc, physical, "heightCm", "Height trend (cm)");
    drawPhysicalTrendChart(doc, physical, "weightKg", "Weight trend (kg)");
    drawBloodPressureTrendChart(doc,physical);
  }

  const monitoring=array(data.physicalMonitoringRequirements);
  if(monitoring.length) doc.section("Physical health monitoring completion",monitoring.map((item)=>`${human(item.measurementKey)}: ${item.scheduleStatus==="not_scheduled"?"not scheduled":item.dueOn?`scheduled for ${formatDate(item.dueOn)}`:"scheduled"}${plain(item.rationale)?`. ${plain(item.rationale)}`:""}`));
  const careActivities=array(data.careActivities);
  if(careActivities.length) doc.section("Services, education and support activities",careActivities.map((item)=>`${formatDate(item.occurredOn)}: ${plain(item.title)} (${human(item.status)}), reported by ${human(item.reportedBy)}.${plain(item.detail)?` ${plain(item.detail)}`:""}`));

  const goals = array(data.goals);
  if (doc.y < 300) doc.newPage();
  doc.section("Personalised goals", goals.map((goal) => `${plain(goal.title)}${goal.status ? ` (${human(goal.status)})` : ""}`));
  doc.section("Strengths and everyday observations", [...array(data.strengths).map((item) => plain(item.reflection)), ...array(data.observations).map((item) => plain(item.observation))]);
  doc.section("Missing or outstanding information", array(content.missingInformation));
  evidenceAndProvenance(doc, content);
}

function renderFamily(doc: ReportWriter, content: ReportContent) {
  const data = record(content.reportData);
  const reviewDate=plain(data.reviewDate)||plain(content.reviewDate);
  doc.title("Your review summary", [doc.patient.givenName,reviewDate?formatDate(reviewDate):""].filter(Boolean).join(" | "));
  if (doc.report.supersedesId) doc.callout("Updated summary", [`This is version ${doc.report.version} of the family review summary. An earlier version remains retained in the clinical record.`]);
  if (data.nextReviewDate) doc.callout("Next review", [formatDate(data.nextReviewDate)]);
  doc.section("What we discussed", [content.whatWasDiscussed, content.familyNarrative]);
  doc.section("Progress and positive developments", array(content.progress));
  doc.section("What's going well", array(data.strengths).map((item) => plain(item.reflection)));
  doc.section("What we are waiting for", [content.outstanding]);
  doc.section("Goals we agreed", array(content.agreedGoals));
  doc.section("Treatment decisions shared with you", [content.treatmentDecisions]);
  doc.section("What happens next", [content.actions, content.familyNextSteps]);
  doc.callout("About this summary", ["Teacher or child responses are not reproduced here unless separately authorised.", "Contact the care team if any information appears incorrect or if circumstances change before the next review."]);
  doc.callout("Urgent help", ["Threadline is not an emergency service and is not monitored around the clock. In an emergency, call Triple Zero (000). For urgent health advice, call your GP or healthdirect on 1800 022 222. For crisis support, call Lifeline on 13 11 14. Children and young people can call Kids Helpline on 1800 55 1800."]);
}

function renderGpProgress(doc: ReportWriter, content: ReportContent) {
  const data = record(content.reportData);
  const practice = record(content.practice);
  const gp = record(content.gp);
  const clinician = record(content.clinician);
  doc.title(practice.name || "Threadline clinical service", [practice.address, practice.phone, practice.secureMessagingId ? `Secure messaging ${practice.secureMessagingId}` : ""].filter(Boolean).join(" | "));
  doc.keyValue([["Date", formatDate(data.reviewDate)], ["To", [gp.name, gp.practice, gp.address].filter(Boolean).join(", ")]]);
  doc.text(`Dear ${plain(gp.salutation) || plain(gp.name) || "Doctor"},`, { gap: 10 });
  doc.text(`Re: ${doc.patient.givenName}${plain(content.patient?.surname) ? ` ${plain(content.patient.surname)}` : ""}${plain(doc.patient.dateOfBirth) ? ` | DOB ${formatDate(doc.patient.dateOfBirth)}` : ""}`, { font: doc.fonts.semibold, gap: 10 });
  doc.text(plain(content.gpSummary) || plain(content.summary), { gap: 10 });
  const medication = array(data.medicationHistory);
  doc.section("Treatment", summariseMedicationCourse(medication));
  const measurements = selectGpComparisons(array(data.measurements));
  doc.section("Monitoring", measurements.slice(0, 6));
  const direction = gpDirectionSummary(array(data.measurements));
  if (direction) doc.text(direction, { size: 7.5, color: MUTED, gap: 7 });
  const physical = array(data.physicalHealth);
  if (physical.length) {
    const first = physical[0], last = physical.at(-1);
    doc.section("Physical health", [
      `Height ${numberUnit(first.heightCm, "cm")} to ${numberUnit(last.heightCm, "cm")} | Weight ${numberUnit(first.weightKg, "kg")} to ${numberUnit(last.weightKg, "kg")}`,
      `Blood pressure ${bloodPressure(first)} to ${bloodPressure(last)} | Heart rate ${numberUnit(first.heartRate, "bpm")} to ${numberUnit(last.heartRate, "bpm")}`,
    ]);
  }
  doc.section("Plan", [plain(content.plan), data.nextReviewDate ? `Next review ${formatDate(data.nextReviewDate)}` : ""]);
  doc.text("Kind regards,", { gap: 10 });
  doc.text([doc.reviewerName, clinician.role, `Provider number: ${plain(clinician.providerNumber) || "not recorded"}`].filter(Boolean).join(" | "), { font: doc.fonts.semibold });
}

function renderTransferSummary(doc: ReportWriter, content: ReportContent) {
  const data = record(content.reportData);
  const transfer = record(content.transfer);
  const isDischarge = transfer.kind === "discharge";
  doc.title(isDischarge ? "Discharge Summary" : "Transfer of Care Summary", `${doc.patient.givenName} | Age ${doc.patient.age} | DOB ${formatDate(doc.patient.dateOfBirth)} | ${formatDate(transfer.date || data.reviewDate)}`);
  doc.keyValue([
    ["From", [doc.reviewerName, transfer.fromService].filter(Boolean).join(", ")],
    ["To", [transfer.receivingClinician, transfer.receivingService].filter(Boolean).join(", ")],
    ["Reason", transfer.reason],
  ]);
  const measurementCount = array(data.measurements).length;
  const physicalCount = array(data.physicalHealth).length;
  doc.callout("The record that moves with the family", [
    countLabel(measurementCount, "measurement record"),
    physicalCount ? countLabel(physicalCount, "physical health record") : "",
    data.measurements?.length ? `Latest measurement ${formatDate(array(data.measurements).at(-1)?.observedOn)}` : "",
  ]);
  doc.section("Summary of care", [transfer.summary]);
  doc.section("Treatment at transfer", [currentMedicationSummary(array(data.medicationHistory)) || "No medication recorded"]);
  doc.section("Handover for the receiving clinician", [
    transfer.handover,
    ...array(content.openActions).map((item) => plain(item.what || item.title || item)),
  ]);
  if (measurementCount || physicalCount) {
    doc.section("Measurement history", compactMeasurementComparisons(array(data.measurements)).slice(0, 8));
    if (array(data.physicalHealth).length) physicalTable(doc, array(data.physicalHealth), "");
    doc.section("Goals the family set", array(data.goals).map((item) => `${plain(item.title)}${item.status ? ` (${human(item.status)})` : ""}`));
    doc.section("Strengths", array(data.strengths).map((item) => plain(item.reflection)));
  }
}

function renderSchoolSummary(doc: ReportWriter, content: ReportContent) {
  const data = record(content.reportData);
  const school = record(content.school);
  const consent = record(content.schoolConsent);
  doc.title(doc.patient.givenName, [school.yearLevel, school.schoolName, data.reviewDate ? `Review ${formatDate(data.reviewDate)}` : ""].filter(Boolean).join(" | "));
  doc.callout("Shared with the family's consent", [
    `Authorised by ${plain(consent.grantedBy)}`,
    consent.grantedAt ? `Recorded ${formatDate(consent.grantedAt)}` : "",
    "Includes only authorised goals, strengths, school functioning, supports and requests to school.",
  ]);
  doc.section(`About ${doc.patient.givenName}`, array(data.strengths).map((item) => plain(item.reflection)));
  doc.section(`${doc.patient.givenName}'s goals at school`, array(data.goals).map((item) => plain(item.title)));
  const schoolComparisons = compactMeasurementComparisons(array(data.measurements));
  doc.section("How school life has been going", schoolComparisons.length ? schoolComparisons : ["No school functioning ratings have been shared for this period."]);
  doc.section("Supports in place at school", array(school.supports));
  doc.section(`A note from ${doc.patient.givenName}'s clinician`, [school.clinicianNote]);
  doc.section("How you can help", array(school.requests));
  doc.keyValue([["Clinician", doc.reviewerName], ["Next review", formatDate(data.nextReviewDate)]]);
  doc.callout("Keeping this private", [`Please keep this summary with ${doc.patient.givenName}'s confidential student records and share it only with staff who support ${doc.patient.givenName}.`]);
  doc.text("This summary does not include diagnosis, medication, physical health, parent or child symptom results, family information, or full questionnaire responses.", { size: 7.5, color: MUTED });
}

function medicationLine(item: any): string {
  const treatment = [medicationDisplayName(item), item.doseValue == null ? "" : `${item.doseValue} ${plain(item.doseUnit)}`, plain(item.schedule)].filter(Boolean).join(" ");
  return `${formatDate(item.occurredOn)}: ${treatment || "Treatment record"}, ${human(item.eventType)}${plain(item.reason) ? `. ${plain(item.reason)}` : ""}`;
}
function medicationDisplayName(item:any):string { const name=plain(item.medicationName),form=plain(item.formulation); return form&&name.toLowerCase().includes(form.toLowerCase())?name:[name,form].filter(Boolean).join(" "); }

function compactMeasurementComparisons(measurements: any[]): string[] {
  return buildReportMeasurementSeries(measurements).map((series) => {
    const first = series.points[0], last = series.points.at(-1)!;
    const role = series.raterName ? `${series.raterName}, ${human(series.informant).toLowerCase()}` : human(series.informant);
    if (first.date === last.date) return `${plainMeasurementLabel(series)}: ${formatScore(series, first.value)} on ${formatDate(first.date)} (${role})`;
    return `${plainMeasurementLabel(series)}: ${formatScore(series, first.value)} on ${formatDate(first.date)} to ${formatScore(series, last.value)} on ${formatDate(last.date)} (${role})`;
  });
}
function selectGpComparisons(measurements: any[]): string[] {
  const series = buildReportMeasurementSeries(measurements);
  const preferred = series.filter((item) => item.instrumentKey.toLowerCase() === "swan" || (item.instrumentKey.toLowerCase().includes("wfirs") && item.domain.toLowerCase() === "overall") || item.instrumentKey.toLowerCase().startsWith("cgi"));
  return (preferred.length ? preferred : series).map((item) => {
    const first=item.points[0],last=item.points.at(-1)!;
    const role = human(item.informant);
    if (first.date === last.date) return `${plainMeasurementLabel(item)}, ${role}: ${formatScore(item, first.value)} on ${formatDate(first.date)}`;
    return `${plainMeasurementLabel(item)}, ${role}: ${formatScore(item, first.value)} on ${formatDate(first.date)} to ${formatScore(item, last.value)} on ${formatDate(last.date)}`;
  });
}
function prioritiseClinicalSeries(series: ReportMeasurementSeries[]): ReportMeasurementSeries[] {
  const rank=(item:ReportMeasurementSeries)=>item.instrumentKey.toLowerCase()==="swan"?0:item.instrumentKey.toLowerCase().startsWith("cgi")?1:item.domain.toLowerCase()==="overall"?2:3;
  return [...series].sort((left,right)=>rank(left)-rank(right)||left.label.localeCompare(right.label));
}
function summariseTolerability(rows:any[]):Array<[string,string]> {
  const groups=new Map<string,any[]>();
  for(const item of rows){const key=`${plain(item.symptom)}|${human(item.informant)}`;groups.set(key,[...(groups.get(key)??[]),item]);}
  return [...groups.entries()].map(([key,items])=>{
    const sorted=items.sort((left,right)=>plain(left.observedOn).localeCompare(plain(right.observedOn)));
    const values=sorted.map((item)=>`${formatDate(item.observedOn)} ${human(item.responseState&&item.responseState!=="answered"?item.responseState:item.severity||"not known")}`).join(" | ");
    return [key.replace("|"," | "),values];
  });
}
function drawTolerabilityMatrix(doc: ReportWriter, rows: any[]) {
  const grouped = summariseTolerability(rows);
  doc.section("Treatment tolerability", ["Reported categories remain descriptive. No medication causality is inferred.", ...grouped.map(([label, value]) => `${label.toLowerCase()}: ${value}`)]);
}
function countLabel(count: number, singular: string): string { return `${count} ${singular}${count === 1 ? "" : "s"}`; }
function sleepObservationLevel(item: any): string {
  if (plain(item.sleepLatencyBand)) return `Time to settle ${human(item.sleepLatencyBand)}`;
  const raw = Number(record(item.sourceSnapshot).rawValue);
  if (Number.isFinite(raw)) return (["None", "Mild", "Moderate", "Severe"] as const)[raw] ?? "Not known";
  const match = plain(item.context).match(/:\s*(none|mild|moderate|severe)\b/i);
  return match ? human(match[1]) : human(item.responseState);
}
function currentMedicationSummary(rows: any[]): string {
  const sorted = [...rows].sort((left, right) => plain(left.occurredOn).localeCompare(plain(right.occurredOn)));
  const latest = sorted.at(-1);
  if (!latest || latest.eventType === "stopped") return "";
  const dose = latest.doseValue == null ? "" : `${latest.doseValue} ${plain(latest.doseUnit)}`;
  return [medicationDisplayName(latest), plain(latest.schedule) || dose, latest.occurredOn ? `recorded ${formatDate(latest.occurredOn)}` : ""].filter(Boolean).join(" | ");
}
function summariseMedicationCourse(rows: any[]): string[] {
  const sorted = [...rows].sort((left, right) => plain(left.occurredOn).localeCompare(plain(right.occurredOn)));
  const start = sorted.find((item) => item.eventType === "started");
  const current = sorted.at(-1);
  if (!start || !current) return sorted.length ? [currentMedicationSummary(sorted)] : [];
  const changes = sorted.filter((item) => item.eventType === "dose_changed");
  return [
    `${medicationDisplayName(start)} started on ${formatDate(start.occurredOn)} at ${start.doseValue} ${plain(start.doseUnit)}.`,
    changes.length ? `Recorded dose changes: ${changes.map((item) => `${formatDate(item.occurredOn)} to ${item.doseValue} ${plain(item.doseUnit)}`).join("; ")}.` : "",
    `Current recorded dose: ${plain(current.schedule) || `${current.doseValue} ${plain(current.doseUnit)}`} as at ${formatDate(current.occurredOn)}.`,
  ].filter(Boolean);
}
function plainMeasurementLabel(series: ReportMeasurementSeries): string {
  const instrument = series.instrumentKey.toLowerCase();
  const domain = human(series.domain).toLowerCase();
  if (instrument === "swan") return `SWAN ${domain}`;
  if (instrument === "wfirs-p" || instrument === "wfirsp") return `WFIRS-P ${domain === "overall" ? "overall functioning" : domain}`;
  if (instrument === "cgi-i") return "CGI-I";
  if (instrument === "cgi-s") return "CGI-S";
  return `${series.instrumentKey.toUpperCase()} ${domain}`.trim();
}
function formatScore(series: ReportMeasurementSeries, value: number): string { return series.instrumentKey.toLowerCase().startsWith("cgi") ? String(Math.round(value)) : value.toFixed(2); }
function progressAtGlance(measurements: any[]): Array<{ label: string; value: string; detail: string }> {
  const series = buildReportMeasurementSeries(measurements);
  const select = (instrument: string, domain: string, informant: string) => series.find((item) => item.instrumentKey.toLowerCase().includes(instrument) && item.domain.toLowerCase() === domain && item.informant === informant && item.points.length >= 1);
  const tile = (label: string, item?: ReportMeasurementSeries) => {
    if (!item) return { label, value: "Not available", detail: "No compatible series in this review." };
    const first = item.points[0], last = item.points.at(-1)!;
    const direction = last.value === first.value ? "unchanged" : last.value < first.value ? "decreased" : "increased";
    return { label, value: formatScore(item, last.value), detail: `${formatScore(item, first.value)} on ${formatDate(first.date)} to ${formatScore(item, last.value)} on ${formatDate(last.date)}; ${direction}.` };
  };
  return [tile("Parent inattention", select("swan", "inattention", "parent")), tile("Teacher inattention", select("swan", "inattention", "teacher")), tile("WFIRS-P overall", select("wfirs", "overall", "parent"))];
}
function gpDirectionSummary(measurements: any[]): string {
  const series = buildReportMeasurementSeries(measurements).filter((item) => item.points.length > 1 && (item.instrumentKey.toLowerCase() === "swan" || item.instrumentKey.toLowerCase().includes("wfirs")));
  if (!series.length) return "";
  return "SWAN and WFIRS-P: higher scores mean more difficulty. Changes are descriptive and do not establish treatment effect.";
}
function numberUnit(value: unknown, unit: string): string { return typeof value === "number" ? `${value} ${unit}` : "not recorded"; }
function bloodPressure(item: any): string { return typeof item?.systolicBp === "number" && typeof item?.diastolicBp === "number" ? `${item.systolicBp}/${item.diastolicBp} mmHg` : "not recorded"; }

function evidenceAndProvenance(doc: ReportWriter, content: ReportContent) {
  const evidence = array(content.evidenceSnapshot);
  if (evidence.length) {
    if (doc.y < 500) doc.newPage(); else doc.y -= 14;
    doc.section("Scientific foundations and provenance", ["The evidence list below is the immutable citation snapshot retained with this report. It records sources linked to the capabilities used at generation time and does not imply that every source validates an individual clinical conclusion."]);
    for (const reference of evidence) {
      doc.text(reference.fullCitation, { size: 8.5, font: doc.fonts.semibold, leading: 12 });
      doc.text(`Source version: ${plain(reference.sourceVersion)} | Review status: ${human(reference.reviewStatus)}${reference.reviewedOn ? ` | Reviewed ${formatDate(reference.reviewedOn)}` : ""}`, { size: 7.5, color: MUTED, gap: 6 });
    }
  }
  doc.section("Report limitations", array(content.limitations));
  doc.section("Approval and provenance", [`Approved by ${doc.reviewerName} on ${formatDate(doc.report.approvedAt || doc.report.createdAt)}.`, "Prepared from the approved structured review snapshot. Original responses, source dates, informants and calculation provenance remain retained in the clinical record.", "Recorded changes are descriptive and are not presented as proven treatment effects.", `Version ${doc.report.version}.`]);
}

function familyLimitations(doc: ReportWriter, content: ReportContent) {
  if (doc.y < 260) doc.newPage(); else doc.y -= 14;
  doc.section("Important context", array(content.limitations));
  doc.section("About this document", [doc.report.status === "approved" ? "This is an approved family summary." : "This is a draft family summary and must not be treated as an approved clinical record.", doc.report.sharingStatus === "shared" ? "The care team explicitly shared this version with the linked family account." : "This version has not been shared with the linked family account.", "It summarises selected information from a clinical review. It does not reproduce the clinical report, questionnaire responses or scientific reference record."]);
}

function reportTypeLabel(report: ReviewReport): string {
  const labels: Record<string,string> = {
    clinical_review: "CLINICAL REVIEW REPORT",
    family_summary: "FAMILY REVIEW SUMMARY",
    primary_care_update: "GP PROGRESS LETTER",
    discharge_summary: record(report.content).transfer?.kind === "transfer" ? "TRANSFER OF CARE SUMMARY" : "DISCHARGE SUMMARY",
    school_monitoring_summary: "SCHOOL PROGRESS SUMMARY",
    diagnostic_background_summary: "DIAGNOSTIC BACKGROUND SUMMARY",
  };
  return labels[report.documentType] ?? report.title.toUpperCase();
}

export interface ReportMeasurementSeries {
  key: string;
  label: string;
  instrumentKey: string;
  instrumentVersion: string;
  scoringKey: string;
  scoringVersion: string;
  domain: string;
  informant: string;
  raterKey: string;
  raterName: string;
  minimum: number;
  maximum: number;
  points: Array<{ date: string; value: number }>;
}

export function buildReportMeasurementSeries(measurements: any[]): ReportMeasurementSeries[] {
  const grouped = new Map<string, ReportMeasurementSeries>();
  for (const item of measurements) {
    const values = record(item.values);
    for (const [domain, value] of Object.entries(values)) {
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      const raterKey = plain(item.raterKey) || plain(item.sessionId) || `${plain(item.informant)}:unidentified`;
      const key = [item.instrumentKey, item.instrumentVersion, item.scoringKey, item.scoringVersion, domain, item.informant, raterKey].map(plain).join("|");
      const range = measurementRange(plain(item.instrumentKey), domain, value);
      const series = grouped.get(key) ?? { key, label: `${plain(item.instrumentKey).toUpperCase()} · ${human(domain)} · ${plain(item.raterName) || human(item.informant)}`, instrumentKey: plain(item.instrumentKey), instrumentVersion: plain(item.instrumentVersion), scoringKey: plain(item.scoringKey), scoringVersion: plain(item.scoringVersion), domain, informant: plain(item.informant), raterKey, raterName: plain(item.raterName) || human(item.informant), minimum: range.minimum, maximum: range.maximum, points: [] };
      series.minimum = Math.min(series.minimum, value);
      series.maximum = Math.max(series.maximum, value);
      series.points.push({ date: plain(item.observedOn), value });
      grouped.set(key, series);
    }
  }
  return [...grouped.values()].map((series) => ({ ...series, points: series.points.sort((left, right) => left.date.localeCompare(right.date)) }));
}

function drawMeasurementCharts(doc: ReportWriter, measurements: any[], medication: any[]) {
  const allSeries = buildReportMeasurementSeries(measurements);
  drawSwanComparisonCharts(doc, allSeries, medication);
  const series = prioritiseClinicalSeries(allSeries.filter((item) => item.points.length >= 2 && item.instrumentKey.toLowerCase() !== "swan" && !item.instrumentKey.toLowerCase().startsWith("cgi") && !item.instrumentKey.toLowerCase().includes("wfirs"))).slice(0, 2);
  for (const item of series) drawMeasurementSeries(doc, item);
  if (series.length) doc.text("Each compatible series retains its instrument, version, scoring method, subscale and rater identity. Missing measurements are not plotted.", { size: 7.5, color: MUTED, gap: 7 });
}

function drawSwanComparisonCharts(doc: ReportWriter, series: ReportMeasurementSeries[], medication: any[]) {
  const swan = series.filter((item) => item.instrumentKey.toLowerCase() === "swan" && item.points.length >= 2);
  const domains = [...new Set(swan.map((item) => item.domain))].filter((domain) => domain === "inattention" || domain.includes("hyperactivity"));
  for (const domain of domains) {
    const candidates = swan.filter((item) => item.domain === domain && (item.informant === "parent" || item.informant === "teacher"));
    if (!candidates.length) continue;
    doc.ensure(205);
    doc.text(`SWAN ${human(domain).toLowerCase()}`, { size: 9, font: doc.fonts.semibold, gap: 4 });
    const x = doc.margin + 36, y = doc.y - 132, width = doc.width - 55, height = 112;
    const allPoints = candidates.flatMap((item) => item.points);
    const dates = allPoints.map((point) => Date.parse(`${point.date}T00:00:00Z`));
    const first = Math.min(...dates), last = Math.max(...dates);
    const mapX = (date: string) => x + ((Date.parse(`${date}T00:00:00Z`) - first) / Math.max(1, last - first)) * width;
    const mapY = (value: number) => y + ((value + 3) / 6) * height;
    doc.page.drawRectangle({ x, y, width, height, borderColor: doc.color(DIVIDER), borderWidth: 0.5 });
    for (let tick = -3; tick <= 3; tick += 1) {
      const py = mapY(tick);
      doc.page.drawLine({ start: { x, y: py }, end: { x: x + width, y: py }, thickness: 0.25, color: doc.color(DIVIDER) });
      doc.page.drawText(String(tick), { x: x - 18, y: py - 3, size: 6, font: doc.fonts.body, color: doc.color(MUTED) });
    }
    candidates.forEach((item, itemIndex) => {
      const color = item.informant === "parent" ? GREEN : [0.16, 0.42, 0.62] as const;
      item.points.forEach((point, pointIndex) => {
        const px = mapX(point.date), py = mapY(point.value);
        if (pointIndex > 0) {
          const prior = item.points[pointIndex - 1];
          doc.page.drawLine({ start: { x: mapX(prior.date), y: mapY(prior.value) }, end: { x: px, y: py }, thickness: 1.4, color: doc.color(color) });
        }
        if (item.informant === "parent") doc.page.drawCircle({ x: px, y: py, size: 3.2, color: doc.color(color) });
        else doc.page.drawRectangle({ x: px - 3, y: py - 3, width: 6, height: 6, color: doc.color(color) });
      });
      const legend = `${item.informant === "parent" ? "Circle" : "Square"}: ${human(item.informant)}`;
      doc.page.drawText(legend, { x: x + itemIndex * 90, y: y - 13, size: 6.5, font: doc.fonts.body, color: doc.color(color) });
    });
    const markerEvents = [...medication].filter((item) => {
      const value = Date.parse(`${plain(item.occurredOn)}T00:00:00Z`);
      return Number.isFinite(value) && value >= first && value <= last && (item.eventType === "started" || item.eventType === "dose_changed");
    });
    markerEvents.forEach((item, index) => {
      const px = mapX(item.occurredOn);
      doc.page.drawLine({ start: { x: px, y }, end: { x: px, y: y + height }, thickness: 0.6, color: doc.color(MUTED) });
      doc.page.drawText(String(index + 1), { x: px + 2, y: y + height - 9, size: 6, font: doc.fonts.semibold, color: doc.color(MUTED) });
    });
    doc.y = y - 27;
    if (markerEvents.length) doc.text(`Treatment context markers: ${markerEvents.map((item, index) => `${index + 1} ${formatDate(item.occurredOn)} ${item.doseValue} ${plain(item.doseUnit)}`).join("; ")}. Markers provide chronology only and do not imply causation.`, { size: 6.8, color: MUTED, gap: 7 });
  }
}

function drawCgiTable(doc: ReportWriter, measurements: any[]) {
  const anchors: Record<number, string> = { 1: "very much improved", 2: "much improved", 3: "minimally improved", 4: "no change", 5: "minimally worse", 6: "much worse", 7: "very much worse" };
  const rows = buildReportMeasurementSeries(measurements).filter((item) => item.instrumentKey.toLowerCase() === "cgi-i").flatMap((series) => series.points.map((point) => [formatDate(point.date), `${Math.round(point.value)}, ${anchors[Math.round(point.value)] ?? "anchor not recorded"}`] as [string, string]));
  if (!rows.length) return;
  doc.ensure(70 + rows.length * 25);
  doc.section("CGI-I clinician ratings", ["Whole-number clinician ratings are presented as discrete observations, not a continuous trajectory."]);
  doc.keyValue(rows);
}

function drawWfirsDomainSummary(doc: ReportWriter, measurements: any[]) {
  const rows = buildReportMeasurementSeries(measurements).filter((item) => item.instrumentKey.toLowerCase().includes("wfirs") && item.points.length >= 2).map((item) => {
    const first = item.points[0], last = item.points.at(-1)!;
    return [human(item.domain), `${first.value.toFixed(2)} to ${last.value.toFixed(2)} (${formatDate(first.date)} to ${formatDate(last.date)})`] as [string, string];
  });
  if (!rows.length) return;
  doc.section("WFIRS-P domain comparison", ["Compatible parent-rated domains are shown separately."]);
  doc.keyValue(rows);
}

function drawMeasurementSeries(doc: ReportWriter, series: ReportMeasurementSeries) {
  doc.ensure(190);
  doc.text(series.label, { size: 8.5, font: doc.fonts.semibold, gap: 4 });
  const x = doc.margin + 36, y = doc.y - 138, width = doc.width - 55, height = 120;
  const minimum = series.minimum;
  const maximum = series.maximum === minimum ? minimum + 1 : series.maximum;
  const dates = series.points.map((point) => Date.parse(`${point.date}T00:00:00Z`));
  const firstDate = Math.min(...dates);
  const lastDate = Math.max(...dates);
  const mapX = (date: string) => x + ((Date.parse(`${date}T00:00:00Z`) - firstDate) / Math.max(1, lastDate - firstDate)) * width;
  const mapY = (value: number) => y + ((value - minimum) / (maximum - minimum)) * height;
  doc.page.drawRectangle({ x, y, width, height, borderColor: doc.color(DIVIDER), borderWidth: 0.5 });
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = minimum + ((maximum - minimum) * tick) / 4;
    const py = mapY(value);
    doc.page.drawLine({ start: { x, y: py }, end: { x: x + width, y: py }, thickness: 0.3, color: doc.color(DIVIDER) });
    doc.page.drawText(value.toFixed(1), { x: x - 30, y: py - 3, size: 6, font: doc.fonts.body, color: doc.color(MUTED) });
  }
  series.points.forEach((point, index) => {
    const px = mapX(point.date), py = mapY(point.value);
    if (index > 0) {
      const prior = series.points[index - 1];
      doc.page.drawLine({ start: { x: mapX(prior.date), y: mapY(prior.value) }, end: { x: px, y: py }, thickness: 1.4, color: doc.color(GREEN) });
    }
    doc.page.drawCircle({ x: px, y: py, size: 3.1, color: doc.color(GREEN) });
  });
  doc.y = y - 17;
  doc.text(series.points.map((point) => `${formatDate(point.date)} ${point.value.toFixed(2)}`).join(" | "), { size: 6.5, color: MUTED, gap: 5 });
}

function measurementTable(doc: ReportWriter, measurements: any[], baselines: any[]) {
  const rows = measurements.slice(-12).reverse();
  doc.section("Recorded measurements", []);
  const baselineIds=new Set(baselines.filter((item)=>item.baselineType==="treatment_baseline").map((item)=>plain(item.resultId)));
  doc.keyValue(rows.map((item) => [formatDate(item.observedOn), `${human(item.informant)} | ${plain(item.raterName)} | ${plain(item.instrumentKey)} ${plain(item.instrumentVersion)} | ${formatMeasurementValues(record(item.values))}${baselineIds.has(plain(item.id))?" | treatment baseline":""}`]));
}

function physicalTable(doc: ReportWriter, rows: any[], firstMedicationStart: string) {
  doc.keyValue(rows.slice(-8).reverse().map((item) => [formatDate(item.observedOn), [item.heightCm == null ? "" : `${item.heightCm} cm`, item.weightKg == null ? "" : `${item.weightKg} kg`, item.bmi == null ? "" : `BMI ${Number(item.bmi).toFixed(1)}`, item.systolicBp == null ? "" : `${item.systolicBp}/${item.diastolicBp} mmHg`, item.heartRate == null ? "" : `${item.heartRate} bpm`, firstMedicationStart&&plain(item.observedOn)<=firstMedicationStart ? "pre-treatment physical record" : ""].filter(Boolean).join(" | ")]));
}

function drawPhysicalTrendChart(doc: ReportWriter, rows: any[], key: "heightCm" | "weightKg", label: string) {
  const points = rows
    .filter((item) => typeof item[key] === "number" && Number.isFinite(item[key]) && plain(item.observedOn))
    .sort((left, right) => plain(left.observedOn).localeCompare(plain(right.observedOn)));
  if (points.length < 2) return;
  doc.ensure(145);
  doc.text(label, { font: doc.fonts.semibold, size: 9, gap: 4 });
  const x = doc.margin + 36, y = doc.y - 92, width = doc.width - 55, height = 75;
  const dates = points.map((item) => Date.parse(`${plain(item.observedOn)}T00:00:00Z`));
  const firstDate = Math.min(...dates), lastDate = Math.max(...dates);
  const values = points.map((item) => Number(item[key]));
  const rawMin = Math.min(...values), rawMax = Math.max(...values);
  const padding = Math.max((rawMax - rawMin) * 0.15, rawMax * 0.03, 1);
  const minValue = Math.floor((rawMin - padding) / 2) * 2, maxValue = Math.ceil((rawMax + padding) / 2) * 2;
  const mapX = (date: string) => x + ((Date.parse(`${date}T00:00:00Z`) - firstDate) / Math.max(1, lastDate - firstDate)) * width;
  const mapY = (value: number) => y + ((value - minValue) / Math.max(1, maxValue - minValue)) * height;
  doc.page.drawRectangle({ x, y, width, height, borderColor: doc.color(DIVIDER), borderWidth: 0.5 });
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = minValue + ((maxValue - minValue) * tick) / 4;
    const py = mapY(value);
    doc.page.drawLine({ start: { x, y: py }, end: { x: x + width, y: py }, thickness: 0.3, color: doc.color(DIVIDER) });
    doc.page.drawText(Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1), { x: x - 30, y: py - 3, size: 6, font: doc.fonts.body, color: doc.color(MUTED) });
  }
  points.forEach((point, index) => {
    const px = mapX(point.observedOn), py = mapY(point[key]);
    if (index > 0) {
      const prior = points[index - 1];
      doc.page.drawLine({ start: { x: mapX(prior.observedOn), y: mapY(prior[key]) }, end: { x: px, y: py }, thickness: 1.2, color: doc.color(GREEN) });
    }
    doc.page.drawCircle({ x: px, y: py, size: 3.2, color: doc.color(GREEN), borderColor: doc.color(INK), borderWidth: 0.3 });
  });
  doc.y = y - 20;
  doc.text(`${formatDate(points[0].observedOn)} to ${formatDate(points.at(-1).observedOn)}. Raw recorded values only. No reference curve, centile or clinical interpretation is applied.`, { size: 7, color: MUTED, gap: 9 });
}

function drawBloodPressureTrendChart(doc:ReportWriter,rows:any[]){
  const points=rows.filter((item)=>typeof item.systolicBp==="number"&&typeof item.diastolicBp==="number"&&plain(item.observedOn)).sort((left,right)=>plain(left.observedOn).localeCompare(plain(right.observedOn)));
  if(points.length<2)return;
  doc.ensure(145);doc.text("Blood pressure history (mmHg)",{font:doc.fonts.semibold,size:9,gap:4});
  const x=doc.margin+36,y=doc.y-92,width=doc.width-55,height=75;
  const dates=points.map((item)=>Date.parse(`${plain(item.observedOn)}T00:00:00Z`)),first=Math.min(...dates),last=Math.max(...dates);
  const values=points.flatMap((item)=>[Number(item.systolicBp),Number(item.diastolicBp)]),minimum=Math.floor((Math.min(...values)-5)/10)*10,maximum=Math.ceil((Math.max(...values)+5)/10)*10;
  const mapX=(date:string)=>x+((Date.parse(`${date}T00:00:00Z`)-first)/Math.max(1,last-first))*width;
  const mapY=(value:number)=>y+((value-minimum)/Math.max(1,maximum-minimum))*height;
  doc.page.drawRectangle({x,y,width,height,borderColor:doc.color(DIVIDER),borderWidth:0.5});
  for(let tick=0;tick<=4;tick+=1){const value=minimum+((maximum-minimum)*tick)/4,py=mapY(value);doc.page.drawLine({start:{x,y:py},end:{x:x+width,y:py},thickness:0.3,color:doc.color(DIVIDER)});doc.page.drawText(value.toFixed(0),{x:x-27,y:py-3,size:6,font:doc.fonts.body,color:doc.color(MUTED)});}
  for(const [key,color] of [["systolicBp",GREEN],["diastolicBp",[0.16,0.42,0.62] as const]] as const){points.forEach((point,index)=>{const px=mapX(point.observedOn),py=mapY(point[key]);if(index>0){const prior=points[index-1];doc.page.drawLine({start:{x:mapX(prior.observedOn),y:mapY(prior[key])},end:{x:px,y:py},thickness:1.2,color:doc.color(color)});}doc.page.drawCircle({x:px,y:py,size:3,color:doc.color(color)});});}
  doc.y=y-20;doc.text(`${formatDate(points[0].observedOn)} to ${formatDate(points.at(-1).observedOn)}. Green is systolic and blue is diastolic. Recorded values only. No threshold or clinical interpretation is applied.`,{size:7,color:MUTED,gap:9});
}

function drawTolerabilityHistory(doc:ReportWriter,rows:any[]){
  const groups=new Map<string,any[]>();
  for(const item of rows){const key=`${plain(item.symptom).toLowerCase()}|${plain(item.informant)}`;groups.set(key,[...(groups.get(key)??[]),item]);}
  const severity:Record<string,number|null>={none:0,mild:1,moderate:2,marked:3,not_known:null};
  for(const items of groups.values()){
    const sorted=items.sort((left,right)=>plain(left.observedOn).localeCompare(plain(right.observedOn)));if(sorted.length<2)continue;
    doc.ensure(110);doc.text(`${plain(sorted[0].symptom)} reported by ${human(sorted[0].informant)}`,{font:doc.fonts.semibold,size:8.5,gap:3});
    const x=doc.margin+36,y=doc.y-68,width=doc.width-55,height=52;doc.page.drawRectangle({x,y,width,height,borderColor:doc.color(DIVIDER),borderWidth:0.5});
    const plotted=sorted.filter((item)=>severity[item.severity]!==null);plotted.forEach((item,index)=>{const px=x+(index/Math.max(1,plotted.length-1))*width,py=y+((severity[item.severity] as number)/3)*height;if(index>0){const prior=plotted[index-1],priorY=y+((severity[prior.severity] as number)/3)*height,priorX=x+((index-1)/Math.max(1,plotted.length-1))*width;doc.page.drawLine({start:{x:priorX,y:priorY},end:{x:px,y:py},thickness:1.2,color:doc.color(GREEN)});}doc.page.drawCircle({x:px,y:py,size:3,color:doc.color(GREEN)});});
    doc.y=y-18;doc.text("Reported categories are none, mild, moderate and marked. Not-known observations remain in the record and are not plotted. This is not a validated scale and no medication causality is inferred.",{size:6.8,color:MUTED,gap:7});
  }
}

function measurementRange(instrumentKey: string, domain: string, value: number) {
  const key = instrumentKey.toLowerCase();
  if (key === "swan") return { minimum: -3, maximum: 3 };
  if (key === "wfirs-p" || key === "wfirsp") return domain.endsWith("_total") ? { minimum: 0, maximum: Math.max(3, Math.ceil(value)) } : { minimum: 0, maximum: 3 };
  if (key === "cgi-s") return { minimum: 1, maximum: 7 };
  if (key === "cgi-i") return { minimum: 1, maximum: 7 };
  return { minimum: Math.min(0, Math.floor(value)), maximum: Math.max(1, Math.ceil(value)) };
}
function formatMeasurementValues(values: Record<string, any>) {
  const entries = Object.entries(values).filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]));
  return entries.length ? entries.map(([key, value]) => `${human(key)} ${value.toFixed(2)}`).join(" | ") : "No derived score";
}
function record(value: unknown): Record<string, any> { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {}; }
function array(value: unknown): any[] { return Array.isArray(value) ? value : []; }
function plain(value: unknown): string { return typeof value === "string" ? value.trim().replace(/[\u2013\u2014]/g, "-") : typeof value === "number" ? String(value) : ""; }
function human(value: unknown): string { const text = plain(value).replaceAll("_", " "); return text ? text.charAt(0).toUpperCase() + text.slice(1) : ""; }
function formatDate(value: unknown): string { const text = plain(value); return text ? displayDate(text) : ""; }
function wrap(value: string, font: PdfFont, size: number, width: number): string[] { const words = value.replace(/\s+/g, " ").trim().split(" "); const lines: string[] = []; let line = ""; for (const word of words) { const candidate = line ? `${line} ${word}` : word; if (font.widthOfTextAtSize(candidate, size) <= width || !line) line = candidate; else { lines.push(line); line = word; } } if (line) lines.push(line); return lines; }
async function fetchBytes(path: string): Promise<ArrayBuffer> { const response = await fetch(path); if (!response.ok) throw new Error(`Report asset unavailable: ${path}`); return response.arrayBuffer(); }
function bytesToBase64(bytes: Uint8Array): string { let binary = ""; for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000)); return btoa(binary); }
function base64ToBytes(value: string): Uint8Array { const binary = atob(value); return Uint8Array.from(binary, (character) => character.charCodeAt(0)); }
