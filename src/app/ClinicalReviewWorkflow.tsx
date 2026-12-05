import { InlineDisclosure } from "../ui/inline-disclosure";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { FeedbackNotice, useFeedback } from "../ui/save-feedback";
import { Disclosure } from "../ui/disclosure";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, Download, FileText, LockKeyhole } from "lucide-react";
import type { ReviewKind, ReviewSectionStatus } from "../domain/model";
import { buildReviewOutputs, createReviewApprovalArtifact, downloadReviewPdf, prepareReview } from "../domain/review";
import { displayDate } from "../domain/longitudinal";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, Section, SectionContent, SectionHeader, PageContainer, PageHeader, SectionHeading } from "../ui/section";
import { Input, Select, Textarea, Checkbox } from "../ui/input";
import { SectionNavigation } from "../ui/section-navigation";
import { FormActions, FormIntro, FormField } from "../ui/form";
import { useDemo } from "./use-demo";
import { SecureReportSharing } from "./SecureReportSharing";
import { EvidenceInfo } from "../ui/evidence-info";
import { beforeAppNavigation } from "./app-navigation";
import { localCalendarDate } from "../domain/calendar-date";

type ReviewDraft = { content: Record<string, string>; status: ReviewSectionStatus; statusReason: string };

function readReviewDraft(form: HTMLFormElement): ReviewDraft {
  const data = new FormData(form);
  const content: Record<string, string> = {};
  for (const [key, value] of data.entries()) if (!["sectionStatus", "statusReason"].includes(key)) content[key] = String(value);
  return { content, status: String(data.get("sectionStatus")) as ReviewSectionStatus, statusReason: String(data.get("statusReason") ?? "") };
}

const fallbackSections = [
  { key: "preparation", label: "Review preparation" }, { key: "symptoms", label: "Symptoms and functioning" },
  { key: "treatment", label: "Treatment and tolerability" }, { key: "physical", label: "Physical health" },
  { key: "goals", label: "Goals and priorities" }, { key: "findings", label: "Clinical findings and decisions" },
  { key: "actions", label: "Agreed actions and next review" }, { key: "report", label: "Review and approve report" },
];

export function ClinicalReviewWorkflow({ patientId, onClose }: { patientId: string; onClose(): void }) {
  const demo = useDemo(); const { state, user } = demo;
  const reviews = state.reviewInstances.filter((item) => item.patientId === patientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const active = reviews.find((item) => !["approved", "shared", "superseded", "cancelled"].includes(item.status)) ?? reviews[0];
  const config = state.reviewConfigurations.find((item) => item.key === active?.configurationKey && item.version === active.configurationVersion);
  const sections = config?.sections?.length ? config.sections : fallbackSections;
  const [sectionKey, setSectionKey] = useState("preparation"); const { notice, kind: noticeKind, setNotice, setError } = useFeedback();
  const [selectedReviewType, setSelectedReviewType] = useState<ReviewKind>("continuing_care");
  const eligibleConfigurations = state.reviewConfigurations.filter((item) => item.applicableReviewTypes.includes(selectedReviewType));
  const [selectedConfiguration, setSelectedConfiguration] = useState("paediatric_adhd_review");
  const [drafts, setDrafts] = useState<Record<string, ReviewDraft>>({});
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const leaving = useRef(false);
  const unsaved = Object.keys(drafts).filter((key) => key.startsWith(`${active?.id}:`));
  const hasUnsaved = useRef(false);
  hasUnsaved.current = unsaved.length > 0;
  const patient = state.patients.find((item) => item.id === patientId)!;
  const preparation = useMemo(() => prepareReview(state, patientId), [state, patientId]);

  function mayLeave() {
    return leaving.current || (!saving.current && (!hasUnsaved.current || window.confirm("Discard your unsaved review changes and leave this review?")));
  }
  function closeReview() {
    if (!mayLeave()) return;
    leaving.current = true;
    try { onClose(); } finally { leaving.current = false; }
  }
  useEffect(() => {
    const navigating = (event: Event) => { if (!event.defaultPrevented && !mayLeave()) event.preventDefault(); };
    const unloading = (event: BeforeUnloadEvent) => { if (hasUnsaved.current || saving.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener(beforeAppNavigation, navigating);
    window.addEventListener("beforeunload", unloading);
    return () => {
      window.removeEventListener(beforeAppNavigation, navigating);
      window.removeEventListener("beforeunload", unloading);
    };
  }, []);

  async function start() { try { const selected = eligibleConfigurations.some((item) => item.key === selectedConfiguration) ? selectedConfiguration : eligibleConfigurations[0]?.key; if (!selected) throw new Error("No applicable review workflow is available."); const id = await demo.startClinicalReview(patientId, selectedReviewType, localCalendarDate(), selected); setNotice(`Review ${id.slice(0, 8)} started.`); } catch (error) { setError(message(error)); } }
  if (!active || ["approved", "shared", "superseded", "cancelled"].includes(active.status)) return <PageContainer><Button variant="ghost" onClick={onClose}><ArrowLeft className="h-4 w-4" />Back to Reviews</Button><Section className="mt-5"><PageHeader className="pt-6" context="Clinical review" title={`Start ${patient.givenName}'s next review`} /><SectionContent><p className="max-w-2xl text-sm text-text-secondary">Choose a purpose and a controlled workflow. Configurations are versioned and provisional. They support documentation but are not approved clinical protocols.</p><div className="mt-5 grid gap-4 sm:grid-cols-2"><FormField className="text-sm font-semibold" label="Review purpose"><Select className="mt-2" value={selectedReviewType} onChange={(event) => { const type = event.target.value as ReviewKind; setSelectedReviewType(type); const first = state.reviewConfigurations.find((item) => item.applicableReviewTypes.includes(type)); if (first) setSelectedConfiguration(first.key); }}><option value="continuing_care">Continuing care</option><option value="treatment_optimisation">Treatment optimisation</option><option value="ad_hoc">Ad hoc</option></Select></FormField><FormField className="text-sm font-semibold" label="Workflow"><Select className="mt-2" value={eligibleConfigurations.some((item) => item.key === selectedConfiguration) ? selectedConfiguration : eligibleConfigurations[0]?.key ?? ""} onChange={(event) => setSelectedConfiguration(event.target.value)}>{eligibleConfigurations.map((item) => <option key={`${item.key}-${item.version}`} value={item.key}>{item.name} · version {item.version}</option>)}</Select></FormField></div><Button className="mt-5" onClick={() => void start()}>Start review</Button><FeedbackNotice tone={noticeKind}>{notice}</FeedbackNotice>{reviews.length ? <ReviewHistory patientId={patientId} /> : null}</SectionContent></Section></PageContainer>;

  const saved = state.reviewSections.find((item) => item.reviewId === active.id && item.sectionKey === sectionKey);
  const reports = state.reviewReports.filter((item) => item.reviewId === active.id);
  const draftKey = `${active.id}:${sectionKey}`;
  function keepDraft(form: HTMLFormElement) {
    const draft = readReviewDraft(form);
    const unchanged = draft.status === (saved?.status ?? "reviewed") && draft.statusReason === (saved?.statusReason ?? "") && Object.entries(draft.content).every(([key, value]) => value === String(saved?.content?.[key] ?? ""));
    setDrafts((previous) => {
      const next = { ...previous };
      if (unchanged) delete next[draftKey];
      else next[draftKey] = draft;
      return next;
    });
    setNotice(null);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || !event.currentTarget.reportValidity()) return;
    const draft = readReviewDraft(event.currentTarget);
    const submittedKey = draftKey;
    const submittedSection = sectionKey;
    saving.current = true; setBusy(true); setNotice(null);
    try {
      await demo.saveReviewSection(active.id, submittedSection, draft.status, draft.content, preparation.facts.map((fact) => ({ type: fact.sourceType, id: fact.sourceId, label: fact.statement })), draft.statusReason);
      setDrafts((previous) => {
        const next = { ...previous }; delete next[submittedKey]; return next;
      });
      setNotice("Section saved. You can leave and resume this review.");
    } catch (error) { setError(message(error)); }
    finally { saving.current = false; setBusy(false); }
  }
  async function generate() { const next = String((state.reviewSections.find((item)=>item.reviewId===active.id&&item.sectionKey==="actions")?.content.nextReviewDate) ?? ""); try { if (!next) throw new Error("Record the agreed next review date before generating reports."); const outputs = buildReviewOutputs(state, active, state.reviewSections.filter((item)=>item.reviewId===active.id), next); await demo.generateReviewOutputs(active.id,next,outputs.carePlan,outputs.clinicianReport,outputs.familySummary); setNotice("Draft care plan, clinical report, and family summary generated from the source snapshot."); } catch(error){setError(message(error));} }
  const currentIndex = sections.findIndex((item)=>item.key===sectionKey);
  return <PageContainer><div className="flex flex-wrap items-center justify-between gap-3"><Button variant="ghost" disabled={busy} onClick={closeReview}><ArrowLeft className="h-4 w-4" />Back to Reviews</Button><div className="flex gap-2"><Badge tone="info">{label(active.reviewType)}</Badge><Badge tone={active.status==="approved"?"success":"warning"}>{label(active.status)}</Badge></div></div>
    <PageHeader className="mt-5" context="Guided clinical review" title={`${patient.givenName}'s review`} description="Focus on the conversation. Existing evidence is assembled once and remains source-linked." />
    <p className="rounded-xl bg-warning-light p-3 text-sm font-semibold text-warning">Draft · not approved · not shared</p><p className="mt-2 text-xs text-text-secondary">Draft edits do not change the approved care plan, next review date or family view. Approval and sharing are separate actions.</p><EvidenceInfo explanationKey="uc-15-structured-clinical-reviews" />
    <FeedbackNotice tone={noticeKind}>{notice}</FeedbackNotice>
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]"><SectionNavigation label="Review section" mode="steps" orientation="vertical" compactAt="lg" value={sectionKey} onChange={(key) => { setSectionKey(key); setNotice(null); }} items={sections.map((item) => ({ value: item.key, label: item.label, badge: drafts[`${active.id}:${item.key}`] ? <span className="ml-auto shrink-0 whitespace-nowrap text-xs text-warning">Unsaved</span> : state.reviewSections.some((entry) => entry.reviewId === active.id && entry.sectionKey === item.key && entry.status === "reviewed") ? <CheckCircle2 className="ml-auto size-4 shrink-0 text-success" aria-label="Saved" /> : undefined }))} />
      <section className="min-w-0">{sectionKey === "preparation" ? <Preparation facts={preparation.facts} missing={preparation.missing} /> : sectionKey === "report" ? unsaved.length ? <Section><SectionHeader heading="Save your review changes"></SectionHeader><SectionContent><p role="status" className="text-sm text-text-secondary">Some sections have unsaved changes. Save them before generating or approving reports.</p><Button className="mt-4" onClick={() => setSectionKey(unsaved[0].slice(active.id.length + 1))}>Return to unsaved section</Button></SectionContent></Section> : <><UnopenedSections sections={sections} saved={state.reviewSections.filter((item) => item.reviewId === active.id)} /><ReportApproval reports={reports} activeReviewId={active.id} nextReviewDate={String(state.reviewSections.find((item) => item.reviewId === active.id && item.sectionKey === "actions")?.content.nextReviewDate ?? "")} onGenerate={generate} /></> : <SectionForm key={`${active.id}-${sectionKey}`} sectionKey={sectionKey} sectionLabel={sections.find((item) => item.key === sectionKey)?.label ?? label(sectionKey)} saved={saved} draft={drafts[draftKey]} busy={busy} onDraftChange={keepDraft} onSubmit={save} />}<div className="mt-5 flex flex-wrap justify-between gap-3"><Button variant="ghost" disabled={currentIndex <= 0} onClick={() => setSectionKey(sections[currentIndex - 1].key)}>Previous</Button><Button variant="secondary" disabled={currentIndex >= sections.length - 1} onClick={() => setSectionKey(sections[currentIndex + 1].key)}>Next section</Button></div></section></div>
  </PageContainer>;
}

function Preparation({ facts, missing }: { facts: ReturnType<typeof prepareReview>["facts"]; missing: string[] }) { const grouped=new Map<string,typeof facts>(); for(const fact of facts) grouped.set(fact.category,[...(grouped.get(fact.category)??[]),fact]); return <div className="space-y-5"><Section><SectionHeader heading="Review preparation" description="Meaningful changes and incomplete information, not the entire patient record."></SectionHeader><SectionContent>{missing.length?<div className="rounded-xl bg-warning-light p-4"><p className="font-semibold text-warning">Needs attention</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-warning">{missing.map((item,index)=><li key={`${index}-${item}`}>{item}</li>)}</ul></div>:<div className="rounded-xl bg-success-light p-4 text-sm text-success">No required evidence gaps were detected.</div>}{[...grouped.entries()].map(([category,items])=><div key={category} className="mt-5"><h3 className="font-semibold text-heading">{category}</h3><div className="mt-2 space-y-2">{items.map((fact)=><article key={fact.id} className="py-4"><p className="font-semibold text-heading">{fact.statement}</p><InlineDisclosure label="Source" accessibleLabel={`Source for ${fact.statement}`}><p className="text-xs text-text-secondary">Source: {fact.sourceType} · {fact.sourceId}</p></InlineDisclosure></article>)}</div></div>)}</SectionContent></Section></div>; }

function UnopenedSections({ sections, saved }: { sections: { key: string; label: string }[]; saved: { sectionKey: string }[] }) {
  const opened = new Set(saved.map((item) => item.sectionKey));
  const missing = sections.filter((item) => !["preparation", "report"].includes(item.key) && !opened.has(item.key));
  if (!missing.length) return null;
  return <div className="mb-4 rounded-xl bg-warning-light p-4 text-sm text-warning"><p className="font-semibold">Not opened</p><p className="mt-1">{missing.map((item) => item.label).join(", ")}. You can complete the review without opening every section.</p></div>;
}

function SectionForm({ sectionKey, sectionLabel, saved, draft, busy, onDraftChange, onSubmit }: {
  sectionKey: string;
  sectionLabel: string;
  saved: any;
  draft?: ReviewDraft;
  busy: boolean;
  onDraftChange(form: HTMLFormElement): void;
  onSubmit(event: FormEvent<HTMLFormElement>): void;
}) {
  const fields: Record<string, { name: string; label: string }[]> = {
    symptoms: [{ name: "progress", label: "Reported progress and everyday functioning" }, { name: "perspectives", label: "Child and family perspectives" }],
    treatment: [{ name: "treatmentDiscussion", label: "Treatment, adherence and tolerability discussed" }, { name: "sleepDiscussion", label: "Sleep observations reviewed, if relevant" }],
    physical: [{ name: "physicalDiscussion", label: "Physical health reviewed" }, { name: "referenceDiscussion", label: "Reference comparisons reviewed without automated interpretation" }],
    goals: [{ name: "goalsDiscussion", label: "Goals, priorities and strengths" }],
    findings: [{ name: "findings", label: "Clinician findings" }, { name: "decisions", label: "Clinician decisions" }, { name: "familyDiscussion", label: "Discussion with child and family" }],
    actions: [{ name: "actions", label: "Agreed actions" }, { name: "supportStrategies", label: "Support strategies" }, { name: "responsibilities", label: "Responsibilities" }, { name: "familyNextSteps", label: "What the family needs to do next" }],
  };
  const visibleFields = fields[sectionKey] ?? [{ name: "notes", label: sectionLabel }];
  const [status, setStatus] = useState<ReviewSectionStatus>(draft?.status ?? saved?.status ?? "reviewed");
  const content = draft?.content ?? saved?.content ?? {};
  return <Section>
    <SectionHeader heading={sectionLabel} description="Imported evidence is shown in preparation. Enter only what was confirmed or decided during this review."></SectionHeader>
    <SectionContent>
      <form onSubmit={onSubmit} onInput={(event) => onDraftChange(event.currentTarget)} onChange={(event) => onDraftChange(event.currentTarget)} className="space-y-4" aria-busy={busy || undefined}>
        <FormIntro />
        {draft ? <p role="status" className="text-sm text-warning">Unsaved changes. Your draft is kept while you move between sections. Save it before leaving this review.</p> : null}
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          {visibleFields.map((field) => <FormField key={field.name} className="block text-sm font-semibold" label={field.label}><Textarea name={field.name} defaultValue={String(content[field.name] ?? "")} className="mt-2" /></FormField>)}
          {sectionKey === "actions" ? <div className="space-y-2"><FormField className="block text-sm font-semibold" label="Next review date" required={status === "reviewed"}><Input name="nextReviewDate" type="date" className="mt-2" required={status === "reviewed"} defaultValue={String(content.nextReviewDate ?? "")} aria-describedby="next-review-date-help" /></FormField><p id="next-review-date-help" className="text-sm text-text-secondary">Required to complete the review and generate reports. You can save an unfinished draft with the section status set to In progress.</p></div> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField className="text-sm font-semibold" label="Section status" required><Select name="sectionStatus" required value={status} onChange={(event) => setStatus(event.target.value as ReviewSectionStatus)} className="mt-2"><option value="reviewed">Reviewed</option><option value="in_progress">In progress</option><option value="deferred">Deferred</option><option value="not_applicable">Not applicable</option></Select></FormField>
            <FormField className="text-sm font-semibold" label="Reason when deferred or not applicable"><Input name="statusReason" className="mt-2" defaultValue={draft?.statusReason ?? saved?.statusReason ?? ""} /></FormField>
          </div>
          <FormActions><Button type="submit" disabled={busy}>{busy ? "Saving..." : "Save section"}</Button></FormActions>
        </fieldset>
      </form>
    </SectionContent>
  </Section>;
}

function ReportApproval({ reports, activeReviewId, nextReviewDate, onGenerate }: { reports: any[]; activeReviewId: string; nextReviewDate: string; onGenerate(): Promise<void> }) {
  const demo = useDemo();
  const [approveFamily, setApproveFamily] = useState(true);
  const { notice, kind: noticeKind, setNotice, setError } = useFeedback();
  const patient = demo.state.patients.find((item) => item.id === reports[0]?.patientId);
  if (!reports.length) return <Section><SectionHeader heading="Review and approve report"></SectionHeader><SectionContent><EmptyState className="border-t-0" icon={FileText} title="No draft reports yet" description="Generate concise deterministic drafts after saving findings, actions and the next review date." action={<Button onClick={() => void onGenerate()}><FileText className="h-4 w-4" aria-hidden="true" />Generate draft reports</Button>} /></SectionContent></Section>;
  const clinicalDraft = reports.find((report) => report.documentType === "clinical_review" && report.status === "draft");
  const familyDraft = reports.find((report) => report.documentType === "family_summary" && report.status === "draft");
  async function approveBundle() {
    try {
      if (!patient || !clinicalDraft) throw new Error("Draft report context is unavailable.");
      const approver = demo.user?.displayName ?? "Reviewing clinician";
      const clinicalPdf = await createReviewApprovalArtifact(clinicalDraft, patient, approver);
      const familyPdf = approveFamily && familyDraft ? await createReviewApprovalArtifact(familyDraft, patient, approver) : null;
      await demo.approveReviewBundleWithArtifacts(activeReviewId, approveFamily && Boolean(familyDraft), nextReviewDate || null, clinicalPdf, familyPdf);
      setNotice(approveFamily && familyDraft ? "Clinical report and family summary approved as immutable versions. Family access remains withheld until explicitly shared." : "Clinical report approved. Family summary approval was deferred.");
    } catch (error) { setError(message(error)); }
  }
  async function approveDeferredFamily(report: any) {
    try {
      if (!patient) throw new Error("Patient context is unavailable.");
      const approver = demo.user?.displayName ?? "Reviewing clinician";
      const artifact = await createReviewApprovalArtifact(report, patient, approver);
      await demo.approveReviewReportWithArtifact(report.id, nextReviewDate || null, artifact);
      setNotice("Family summary approved with an immutable PDF artifact. Sharing remains a separate action.");
    } catch (error) { setError(message(error)); }
  }
  async function prepareAdditional(reportType: string) { try { await demo.prepareAdditionalReviewReport(activeReviewId, reportType); setNotice("Controlled report draft prepared from the frozen review sources."); } catch (error) { setError(message(error)); } }
  async function approveAdditional(report: any) { try { if (!patient) throw new Error("Patient context is unavailable."); const approver = demo.user?.displayName ?? "Reviewing clinician"; const artifact = await createReviewApprovalArtifact(report, patient, approver); await demo.approveReviewReportWithArtifact(report.id, nextReviewDate || null, artifact); setNotice(`${report.title} approved with an immutable PDF artifact.`); } catch (error) { setError(message(error)); } }
  async function download(report: any, reviewerName: string) { try { if (!patient) throw new Error("Patient context is unavailable."); await downloadReviewPdf(report, patient, reviewerName); } catch (error) { setError(message(error)); } }
  return <div className="space-y-4">
    {clinicalDraft ? <Section><SectionHeader heading="Complete this clinical review" description="Approval decision"></SectionHeader><SectionContent>
      <p className="text-sm text-text-secondary">Approval freezes the clinical report. The family summary may be approved at the same time or deliberately deferred. Approval never shares it automatically.</p>
      {familyDraft ? <label className="mt-4 flex items-start gap-3 rounded-xl border border-divider p-4 text-sm"><Checkbox className="mt-1"  checked={approveFamily} onChange={(event) => setApproveFamily(event.target.checked)} /><span><span className="block font-semibold text-heading">Approve the family summary now</span><span className="mt-1 block text-text-secondary">Keep checked only after reviewing the family-facing wording. Sharing remains a separate explicit action.</span></span></label> : null}
      <div className="mt-4 flex flex-wrap items-center gap-3"><Button onClick={() => void approveBundle()}><LockKeyhole className="h-4 w-4" />{approveFamily && familyDraft ? "Approve clinical and family reports" : "Approve clinical report"}</Button>{notice ? <span className="text-sm text-text-secondary">{notice}</span> : null}</div>
      <Disclosure className="mt-5 py-4"><summary>Prepare another controlled document</summary><p className="mt-2 text-sm text-text-secondary">These provisional templates organise clinician-authored facts within measurement-based care. They do not perform a diagnostic assessment or generate recommendations.</p><div className="mt-3 flex flex-wrap gap-2">{demo.state.reportTemplates.filter((template) => !["clinical_review","family_summary"].includes(template.reportType)).map((template) => <Button key={template.id} variant="secondary" onClick={() => void prepareAdditional(template.reportType)}>{template.title}</Button>)}</div></Disclosure>
    </SectionContent></Section> : null}
    {reports.map((report) => {
    const superseded = reports.some((candidate) => candidate.supersedesId === report.id && candidate.status === "approved");
    const reviewer = demo.state.users.find((item) => item.id === report.reviewerId)?.displayName ?? "Reviewing clinician";
    const author = demo.state.users.find((item) => item.id === report.authorId)?.displayName ?? reviewer;
    const approver = demo.state.users.find((item) => item.id === report.approvedBy)?.displayName ?? (report.approvedBy ? "Authorised approver" : "Awaiting approval");
    return <Section key={report.id}><SectionHeader><div className="flex flex-wrap justify-between gap-3"><div><SectionHeading>{report.title}</SectionHeading><p className="mt-1 text-sm text-text-secondary">{report.audience} · version {report.version} · source and evidence snapshots retained</p></div><Badge tone={report.status === "approved" && !superseded ? "success" : "warning"}>{label(superseded ? "superseded" : report.status)}</Badge></div></SectionHeader><SectionContent>
      <p className="text-sm text-text-secondary">{report.audience === "family" ? String(report.content.whatWasDiscussed ?? "") : String(report.content.summary ?? "")}</p><p className="mt-2 text-xs text-text-secondary">Controlled template: {report.templateKey} version {report.templateVersion} · document type {report.documentType.replaceAll("_", " ")}</p>
      <LabelValueList columns={3} className="mt-4 rounded-xl bg-workspace-bg p-4"><LabelValue label="Reviewing clinician">{reviewer}</LabelValue><LabelValue label="Author">{author}</LabelValue><LabelValue label="Approver">{approver}</LabelValue></LabelValueList>
      {report.status === "draft" ? <DraftReportEditor report={report} /> : null}
      {report.status === "revoked" ? <p className="mt-3 text-sm text-text-secondary">Revoked: {report.revocationReason}</p> : null}
      {report.audience === "family" && report.status === "approved" ? <p className="mt-3 text-sm text-text-secondary">Family access: <span className="font-semibold text-heading">{report.sharingStatus === "shared" ? "explicitly shared" : report.sharingStatus === "sharing_revoked" ? "sharing revoked" : "withheld"}</span></p> : null}
      <div className="mt-5 flex flex-wrap gap-3">{report.status === "draft" && report.documentType === "family_summary" && !clinicalDraft ? <Button onClick={() => void approveDeferredFamily(report)}><LockKeyhole className="h-4 w-4" />Approve deferred family summary</Button> : null}{report.status === "draft" && !["clinical_review","family_summary"].includes(report.documentType) ? <Button onClick={() => void approveAdditional(report)}><LockKeyhole className="h-4 w-4" />Approve controlled document</Button> : null}{patient ? <Button variant="secondary" onClick={() => void download(report, report.status === "approved" ? approver : reviewer)}><Download className="h-4 w-4" />Download PDF</Button> : null}{report.status === "approved" && report.audience === "clinician" && !superseded ? <Button variant="ghost" onClick={() => void demo.createReportAmendment(report.id)}>Create amendment</Button> : null}{report.status === "approved" && report.audience === "family" && report.sharingStatus !== "shared" && !superseded ? <Button onClick={() => void demo.shareFamilyReviewReport(report.id, true)}>Share with linked family</Button> : null}</div>
      {report.status === "approved" && !superseded ? <RevocationControl reportId={report.id} /> : null}
      {report.status === "approved" && report.audience === "clinician" && !superseded ? <SecureReportSharing report={report} /> : null}
    </SectionContent></Section>;
  })}<p className="text-xs text-text-secondary">Review {activeReviewId.slice(0, 8)} uses deterministic structured synthesis only. No external AI service is called.</p></div>;
}

function DraftReportEditor({ report }: { report: any }) {
  const demo = useDemo();
  const [value, setValue] = useState(report.audience === "family" ? String(report.content.familyNarrative ?? "") : String(report.content.summary ?? ""));
  const [fields, setFields] = useState<Record<string, string | boolean>>({
    practiceName: String(report.content.practice?.name ?? ""), practiceAddress: String(report.content.practice?.address ?? ""), practicePhone: String(report.content.practice?.phone ?? ""), secureMessagingId: String(report.content.practice?.secureMessagingId ?? ""),
    gpName: String(report.content.gp?.name ?? ""), gpPractice: String(report.content.gp?.practice ?? ""), gpAddress: String(report.content.gp?.address ?? ""), gpSummary: String(report.content.gpSummary ?? ""), plan: String(report.content.plan ?? ""),
    receivingClinician: String(report.content.transfer?.receivingClinician ?? ""), receivingService: String(report.content.transfer?.receivingService ?? ""), transferReason: String(report.content.transfer?.reason ?? ""), transferSummary: String(report.content.transfer?.summary ?? ""), transferDate: String(report.content.transfer?.date ?? ""), transferKind: String(report.content.transfer?.kind ?? "transfer"), handover: String(report.content.transfer?.handover ?? ""),
    schoolName: String(report.content.school?.schoolName ?? ""), yearLevel: String(report.content.school?.yearLevel ?? ""), grantedByName: String(report.content.schoolConsent?.grantedBy ?? ""), clinicianNote: String(report.content.school?.clinicianNote ?? ""), supports: String((report.content.school?.supports ?? []).join("\n")), requests: String((report.content.school?.requests ?? []).join("\n")), includeSocialFunctioning: report.content.schoolConsent?.includeSocialFunctioning === true,
  });
  const [saved, setSaved] = useState(false);
  const key = report.audience === "family" ? "familyNarrative" : "summary";
  const update = (name: string, value: string | boolean) => { setFields((current) => ({ ...current, [name]: value })); setSaved(false); };
  async function saveDraft() {
    let addition: Record<string, unknown> = {};
    if (report.documentType === "primary_care_update") addition = { practice: { name: fields.practiceName, address: fields.practiceAddress, phone: fields.practicePhone, secureMessagingId: fields.secureMessagingId }, gp: { name: fields.gpName, practice: fields.gpPractice, address: fields.gpAddress }, gpSummary: fields.gpSummary, plan: fields.plan };
    if (report.documentType === "discharge_summary") addition = { transfer: { receivingClinician: fields.receivingClinician, receivingService: fields.receivingService, reason: fields.transferReason, summary: fields.transferSummary, date: fields.transferDate, kind: fields.transferKind, handover: fields.handover } };
    if (report.documentType === "school_monitoring_summary") {
      const authorisationId = await demo.recordSchoolReportAuthorisation({ patientId: report.patientId, schoolName: String(fields.schoolName), grantedByName: String(fields.grantedByName), includeSocialFunctioning: fields.includeSocialFunctioning === true });
      addition = { school: { schoolName: fields.schoolName, yearLevel: fields.yearLevel, clinicianNote: fields.clinicianNote, supports: lines(fields.supports), requests: lines(fields.requests) }, schoolConsent: { valid: true, authorisationId, grantedBy: fields.grantedByName, grantedAt: new Date().toISOString(), scope: ["school_progress_summary"], includeSocialFunctioning: fields.includeSocialFunctioning === true } };
    }
    await demo.updateDraftReportContent(report.id, { ...report.content, ...addition, [key]: value, designVersion: "2.0", narrativeOrigin: report.audience === "family" ? "generated_then_clinician_edited" : report.content.narrativeOrigin });
    setSaved(true);
  }
  const textField = (name: string, labelText: string, multiline = false) => <FormField label={labelText}>{multiline ? <Textarea className="mt-2" value={String(fields[name] ?? "")} onChange={(event) => update(name, event.target.value)} /> : <Input className="mt-2" value={String(fields[name] ?? "")} onChange={(event) => update(name, event.target.value)} />}</FormField>;
  return <Section className="mt-4 py-4"><FormField className="block text-sm font-semibold" label={<>{report.audience === "family" ? "Family-facing narrative" : "Clinical summary"}</>}><Textarea className="mt-2" value={value} onChange={(event) => { setValue(event.target.value); setSaved(false); }} /></FormField>
    {report.documentType === "primary_care_update" ? <div className="mt-4 grid gap-4 sm:grid-cols-2">{textField("practiceName","Practice name")}{textField("practiceAddress","Practice address")}{textField("practicePhone","Practice phone")}{textField("secureMessagingId","Secure messaging ID")}{textField("gpName","GP name")}{textField("gpPractice","GP practice")}{textField("gpAddress","GP address")}{textField("gpSummary","Summary for the GP",true)}{textField("plan","Plan",true)}</div> : null}
    {report.documentType === "discharge_summary" ? <div className="mt-4 grid gap-4 sm:grid-cols-2">{textField("receivingClinician","Receiving clinician")}{textField("receivingService","Receiving service")}{textField("transferDate","Transfer or discharge date")}{textField("transferReason","Reason",true)}{textField("transferSummary","Summary of care",true)}{textField("handover","Handover instructions",true)}<FormField className="text-sm font-semibold" label="Document purpose"><Select className="mt-2" value={String(fields.transferKind)} onChange={(event)=>update("transferKind",event.target.value)}><option value="transfer">Transfer of care</option><option value="discharge">Discharge</option></Select></FormField></div> : null}
    {report.documentType === "school_monitoring_summary" ? <div className="mt-4 grid gap-4 sm:grid-cols-2">{textField("schoolName","Nominated school")}{textField("yearLevel","Year level")}{textField("grantedByName","Authorising family member")}{textField("clinicianNote","Note to school",true)}{textField("supports","Supports in place, one per line",true)}{textField("requests","Requests to school, one per line",true)}<label className="flex items-start gap-3 rounded-xl border border-divider p-3 text-sm"><Checkbox className="mt-1"  checked={fields.includeSocialFunctioning===true} onChange={(event)=>update("includeSocialFunctioning",event.target.checked)}/><span><span className="font-semibold">Include social functioning</span><span className="mt-1 block text-text-secondary">Off by default. Select only where the recorded family authority explicitly includes it.</span></span></label></div> : null}
    <div className="mt-3 flex flex-wrap items-center gap-3"><Button variant="secondary" onClick={() => void saveDraft()}>Save report details</Button>{saved ? <span className="text-sm text-success">Saved and audited</span> : null}</div><p className="mt-2 text-xs text-text-secondary">Editable before approval only. Required purpose-specific fields are checked at approval. Approval creates an immutable version.</p></Section>;
}

function lines(value: unknown): string[] { return String(value ?? "").split(/\r?\n/).map((item)=>item.trim()).filter(Boolean); }

function RevocationControl({ reportId }: { reportId: string }) { const demo=useDemo(); const [open,setOpen]=useState(false); const [reason,setReason]=useState(""); if(!open)return <Button className="mt-3" variant="ghost" onClick={()=>setOpen(true)}>Revoke report</Button>; return <Section className="mt-4 py-4"><p className="text-sm font-semibold text-heading">Revoke this approved version</p><p className="mt-1 text-sm text-text-secondary">The immutable content is retained. Family access is removed and the reason is audited.</p><Input className="mt-3" value={reason} onChange={(event)=>setReason(event.target.value)} placeholder="Required revocation reason"/><div className="mt-3 flex gap-2"><Button disabled={!reason.trim()} onClick={()=>void demo.revokeReviewReport(reportId,reason.trim())}>Confirm revocation</Button><Button variant="ghost" onClick={()=>{setOpen(false);setReason("");}}>Cancel</Button></div></Section>; }

export function ReviewHistory({ patientId, reviewId, embedded = false }: { patientId: string; reviewId?: string; embedded?: boolean }) {
  const { state, user } = useDemo();
  const [showAllReports, setShowAllReports] = useState(false);
  const reports = state.reviewReports
    .filter((item) => item.patientId === patientId && (!reviewId || item.reviewId === reviewId) && (user?.role === "clinician" || (item.audience === "family" && item.status === "approved" && item.sharingStatus === "shared" && !item.revokedAt && !state.reviewReports.some((newer) => newer.patientId === patientId && newer.supersedesId === item.id && newer.status === "approved"))))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const visibleReports = showAllReports ? reports : reports.slice(0, 4);
  const patient = state.patients.find((item) => item.id === patientId);
  if (!reports.length) return embedded ? <EmptyState compact className="border-t-0" icon={FileText} title="No reports recorded for this review" description="Reports will appear after they are generated and saved for this review." /> : <Section className="mt-6"><SectionHeader heading="Review history"></SectionHeader><SectionContent><EmptyState compact className="border-t-0" icon={FileText} title="No clinical review reports yet" description="Saved review reports will appear here with their date, audience and sharing status." /></SectionContent></Section>;
  const content = <><div className="space-y-3">{visibleReports.map((report) => {
    const review = state.reviewInstances.find((item) => item.id === report.reviewId);
    const superseded = state.reviewReports.some((candidate) => candidate.patientId === patientId && candidate.supersedesId === report.id && candidate.status === "approved");
    const approverName = state.users.find((item) => item.id === report.approvedBy)?.displayName ?? (report.approvedBy ? "Authorised approver" : user?.displayName ?? "Reviewing clinician");
    return <Section key={report.id} className="py-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{report.title}</p><p className="mt-1 text-sm text-text-secondary">{review ? label(review.reviewType) : "Clinical review"} · version {report.version} · {report.approvedAt ? displayDate(report.approvedAt) : "Draft"}</p>{report.audience === "family" && user?.role === "clinician" ? <p className="mt-1 text-sm text-text-secondary">Family access: {report.sharingStatus.replaceAll("_", " ")}</p> : null}{report.status === "revoked" ? <p className="mt-1 text-sm text-text-secondary">Revoked: {report.revocationReason}</p> : null}</div><div className="flex gap-2"><Badge tone={report.status === "approved" && !superseded ? "success" : "warning"}>{label(superseded ? "superseded" : report.status)}</Badge>{patient ? <Button variant="ghost" onClick={() => void downloadReviewPdf(report, patient, approverName).catch((error) => window.alert(message(error)))}>PDF</Button> : null}</div></div>{embedded && report.audience === "family" && report.content.whatWasDiscussed ? <p className="mt-3 max-w-3xl text-sm leading-relaxed text-text-secondary">{String(report.content.whatWasDiscussed)}</p> : null}{user?.role === "clinician" && report.status === "approved" && !report.revokedAt && report.audience === "family" && !superseded ? <FamilyReportAccess reportId={report.id} shared={report.sharingStatus === "shared"} /> : null}{user?.role === "clinician" && report.status === "approved" && report.audience === "clinician" && !superseded ? <SecureReportSharing report={report} /> : null}</Section>;
  })}</div>{reports.length > 4 ? <Button className="mt-4" variant="ghost" onClick={() => setShowAllReports((current) => !current)}>{showAllReports ? "Show fewer reports" : `Show all ${reports.length} reports`}</Button> : null}</>;
  return embedded ? content : <Section className="mt-6"><SectionHeader heading="Review history"></SectionHeader><SectionContent>{content}</SectionContent></Section>;
}
function FamilyReportAccess({ reportId, shared }: { reportId: string; shared: boolean }) {
  const demo = useDemo();
  const [revoking, setRevoking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  async function changeAccess(revoke: boolean) {
    if (pending.current || (revoke && !reason.trim())) return;
    pending.current = true; setBusy(true); setError(null);
    try {
      if (revoke) await demo.revokeReviewReport(reportId, reason.trim());
      else await demo.shareFamilyReviewReport(reportId, false);
      setRevoking(false); setReason("");
    } catch (failure) { setError(message(failure)); }
    finally { pending.current = false; setBusy(false); }
  }
  return <div className="mt-4" aria-busy={busy}>
    <div className="flex flex-wrap gap-3">
      {!shared ? <Button disabled={busy} onClick={() => void changeAccess(false)}>Share with linked family</Button> : null}
      {!revoking ? <Button variant="ghost" disabled={busy} onClick={() => { setRevoking(true); setError(null); }}>Revoke report</Button> : null}
    </div>
    {revoking ? <form className="mt-4 max-w-xl space-y-3" onSubmit={(event) => { event.preventDefault(); void changeAccess(true); }}>
      <p className="text-sm text-text-secondary">Family access will be removed. The report and reason remain in the care record.</p>
      <FormField label="Revocation reason" required><Input value={reason} disabled={busy} required onChange={(event) => setReason(event.target.value)} /></FormField>
      <div className="flex gap-3"><Button type="submit" disabled={busy || !reason.trim()}>Confirm revocation</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => { setRevoking(false); setReason(""); setError(null); }}>Cancel</Button></div>
    </form> : null}
    {error ? <p role="alert" className="mt-3 text-sm text-error">{error}</p> : null}
  </div>;
}
function label(value:string){const text=value.replaceAll("_"," ");return text.charAt(0).toUpperCase()+text.slice(1);}
function message(error:unknown){return error instanceof Error?error.message:"Unable to complete review action.";}
