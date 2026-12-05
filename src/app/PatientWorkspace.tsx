import { Disclosure } from "../ui/disclosure";
import { ArrowLeft, CalendarDays, ClipboardList, Download, FileText, Link2, ShieldCheck, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useDemo } from "./use-demo";
import type { CareRole } from "../domain/model";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, PageContainer, PageHeader, Section, SectionContent, SectionHeader, SectionHeading } from "../ui/section";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { Input, Select, Checkbox } from "../ui/input";
import { ConsentControls } from "./ConsentControls";
import { syntheticEvidencePackage, syntheticMeasurementImport } from "../data/import-fixtures";
import { MeasurementPanel } from "./MeasurementPanel";
import { collectionReadiness, requestStatusLabel } from "../domain/collection";
import { LongitudinalCare } from "./LongitudinalPanels";
import { changesSince, displayDate } from "../domain/longitudinal";
import { ClinicalReviewWorkflow, ReviewHistory } from "./ClinicalReviewWorkflow";
import { FamilyClinicianPanels } from "./FamilyClinicianPanels";
import { CareModeTransitionPanel, ChildParticipationPanel, SleepMonitoringPanel } from "./GoalD2Panels";
import { ReceivedThreadHistory } from "./ThreadExperience";
import { RecordTimeline, RecordTimelineEntry } from "../ui/record-timeline";
import { ClinicianNowChapter, EarlierChapters, FamilyStory } from "./StoryRecord";
import { ConnectedProductsPanel } from "./ConnectedProductsPanel";
import { threadContributions, threadSummary } from "../domain/thread-experience";
import { ThreadLine } from "../ui/thread-line";
import { featureFlags } from "../lib/feature-flags";
import { ThreadlinePatientWorkspace } from "./ThreadlinePatientWorkspace";
import type { WorkspaceLocation } from "./app-navigation";

type StoryPanel = "story" | "evidence" | "record" | "sharing" | "reports";

export function PatientWorkspace({ patientId, initialPanel = "story", onBack, location, onLocationChange }: { patientId: string; initialPanel?: "story" | "evidence"; onBack(): void; location?: WorkspaceLocation; onLocationChange?(next: Partial<WorkspaceLocation>): void }) {
  const { state, store, user } = useDemo();
  const [localPanel, setLocalPanel] = useState<StoryPanel>(initialPanel);
  const panel: StoryPanel = location ? location.panel === "care" ? "record" : ["story", "evidence", "sharing", "reports"].includes(location.panel) ? location.panel as StoryPanel : "story" : localPanel;
  const setPanel = (next: StoryPanel) => onLocationChange ? onLocationChange({ panel: next === "record" ? "care" : next, requestId: undefined, reviewOpen: false }) : setLocalPanel(next);
  const [localReviewOpen, setLocalReviewOpen] = useState(false);
  const reviewOpen = location?.reviewOpen ?? localReviewOpen;
  const setReviewOpen = (next: boolean) => onLocationChange ? onLocationChange({ reviewOpen: next }) : setLocalReviewOpen(next);
  if (featureFlags.threadChapters && user?.role === "clinician") return <ThreadlinePatientWorkspace patientId={patientId} initialPanel={initialPanel} onBack={onBack} location={location} onLocationChange={onLocationChange} />;
  if (!user) return null;
  const patient = store.patientForUser(state, patientId);
  if (reviewOpen && user.role === "clinician") return <ClinicalReviewWorkflow patientId={patientId} onClose={() => setReviewOpen(false)} />;
  if (user.role === "family" && panel === "sharing") return <PageContainer>
    <Button variant="ghost" className="-ml-3 mb-4" onClick={() => setPanel("story")}><ArrowLeft className="size-4" aria-hidden="true" />Back to {patient.givenName}'s story</Button>
    <PageHeader title="Sharing and care team" description={patient.givenName} />
    <div className="space-y-8"><CareTeam patientId={patientId} /><ConnectedProductsPanel patientId={patientId} /><Profile patientId={patientId} /><CareModeTransitionPanel patientId={patientId} /></div>
  </PageContainer>;
  if (user.role === "family") return <PageContainer><Button variant="ghost" onClick={onBack}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back</Button><div className="mt-5">{panel === "story" ? <FamilyStory patientId={patientId} onOpenCheckIn={() => setPanel("evidence")} onOpenSharing={() => setPanel("sharing")} /> : <><h1 className="sr-only">{patient.givenName} measurements</h1><Button variant="ghost" onClick={() => setPanel("story")}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to {patient.givenName}'s story</Button><div className="mt-5">{panel === "evidence" ? <><h2 className="mb-5 font-serif text-3xl text-heading">{location?.requestId ? "Your questionnaire" : "Your questionnaires"}</h2><MeasurementPanel key={location?.requestId ?? "all"} patientId={patientId} requestId={location?.requestId} sections={location?.requestId ? "requests" : "all"} /></> : null}</div></>}</div></PageContainer>;
  const contributions = threadContributions(state, patientId);
  return (
    <PageContainer>
      <Button variant="ghost" onClick={onBack}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</Button>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3"><Badge tone="warning">{patient.label}</Badge><span className="text-sm text-text-secondary">Age {patient.age}</span></div>
          <h1 className="mt-3 font-serif text-4xl text-heading md:text-5xl">{patient.givenName}</h1>
          <p className="mt-2 text-text-secondary">What changed, what is outstanding, and what happens next.</p>
        </div>
        <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => setPanel("record")}>Record information</Button><Button variant="ghost" onClick={() => setPanel("evidence")}>Evidence</Button><Button variant="ghost" onClick={() => setPanel("sharing")}>Care team and sharing</Button><Button variant="ghost" onClick={() => setPanel("reports")}><FileText className="h-4 w-4" aria-hidden="true" />Reports and export</Button></div>
      </div>
      <Section className="mt-6 py-5"><ThreadLine contributions={contributions} size="strip" /><p className="mt-2 text-sm font-semibold text-heading">{threadSummary(contributions)}</p><p className="mt-1 text-xs text-text-secondary">The Thread shows source-attributed continuity. It is not a severity or record-completeness indicator.</p></Section>
      <div className="mt-7">
        {panel !== "story" ? <Button className="mb-5" variant="ghost" onClick={() => setPanel("story")}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to Now</Button> : null}
        {panel === "story" ? <div className="space-y-8"><ClinicianNowChapter patientId={patientId} onOpenEvidence={() => setPanel("evidence")} onStartReview={() => setReviewOpen(true)} /><EarlierChapters state={state} patientId={patientId} audience="clinician" /></div> : null}
        {panel === "evidence" ? <div className="space-y-6"><MeasurementPanel patientId={patientId} /><ReceivedThreadHistory state={state} patientId={patientId} audience="clinician" /></div> : null}
        {panel === "record" ? <div className="space-y-6"><SchoolContext patientId={patientId} /><LongitudinalCare patientId={patientId} /><SleepMonitoringPanel patientId={patientId} /><ChildParticipationPanel patientId={patientId} /><FamilyClinicianPanels patientId={patientId} /></div> : null}
        {panel === "sharing" ? <div className="space-y-6"><CareTeam patientId={patientId} /><ConnectedProductsPanel patientId={patientId} /><ConsentControls patientId={patientId} /><CareModeTransitionPanel patientId={patientId} /></div> : null}
        {panel === "reports" ? <div className="space-y-6"><ReviewHistory patientId={patientId} /><Profile patientId={patientId} /></div> : null}
      </div>
    </PageContainer>
  );
}

function SchoolContext({ patientId }: { patientId: string }) {
  const { state } = useDemo();
  const records = state.measurementSessions.filter((session) => session.patientId === patientId && session.informant === "teacher" && session.status === "submitted" && typeof session.assistance?.schoolSupports === "string" && session.assistance.schoolSupports.trim());
  if (!records.length) return null;
  return <Section><SectionHeader heading="School context" description="Teacher-reported supports and adjustments, kept with the original contribution."></SectionHeader><SectionContent><div className="space-y-3">{records.map((session) => <article key={session.id} className="divider-row py-4"><div className="flex flex-wrap justify-between gap-2 text-xs text-text-secondary"><Badge tone="info">{session.contributorLabel || "Teacher contribution"}</Badge><span>{session.submittedAt ? displayDate(session.submittedAt) : "Submission date unavailable"}</span></div><p className="mt-3 whitespace-pre-wrap text-sm">{String(session.assistance.schoolSupports)}</p></article>)}</div><p className="mt-4 text-xs text-text-secondary">Contextual evidence only. No automated interpretation or recommendation is generated.</p></SectionContent></Section>;
}

function Overview({ patientId }: { patientId: string }) {
  const { state } = useDemo();
  const [showAllRequests, setShowAllRequests] = useState(false);
  const patient = state.patients.find(({ id }) => id === patientId)!;
  const requests = state.measurementRequests.filter((request) => request.patientId === patientId);
  const relationships = state.relationships.filter((relationship) => relationship.patientId === patientId && relationship.status === "active");
  const nextAction = state.actions.find((action) => action.patientId === patientId && action.status === "open");
  const readiness = collectionReadiness(requests);
  const medication = state.medicationEvents.find((item) => item.patientId === patientId);
  const latestPhysical = state.physicalHealthMeasurements.find((item) => item.patientId === patientId && (item.recordStatus ?? "active") === "active");
  const activeGoals = state.personalisedGoals.filter((item) => item.patientId === patientId && item.status === "active");
  const previousReview = state.clinicalReviews.filter((item) => item.patientId === patientId).map((item) => item.reviewedOn).sort().at(-1) ?? "1970-01-01";
  const changed = changesSince(state, patientId, previousReview).slice(0, 4);
  const requestPriority: Record<string, number> = { overdue: 0, requested: 1, in_progress: 2, completed: 3, cancelled: 4 };
  const orderedRequests = [...requests].sort((left, right) => (requestPriority[left.status] ?? 5) - (requestPriority[right.status] ?? 5));
  const visibleRequests = showAllRequests ? orderedRequests : orderedRequests.slice(0, 6);
  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      <div className="space-y-6">
        <Section className="bg-heading text-white">
          <SectionContent className="">
            <p className="text-xs font-semibold uppercase tracking-label text-primary-light">Next action</p>
            <h2 className="mt-3 font-serif text-3xl">{nextAction?.title ?? "No open actions"}</h2>
            <p className="mt-3 max-w-2xl text-white/75">{nextAction?.detail ?? "All recorded actions are complete."}</p>
            {nextAction ? <p className="mt-4 text-sm font-semibold text-primary-light">{nextAction.dueLabel}</p> : null}
          </SectionContent>
        </Section>
        <Section>
          <SectionHeader heading="Current picture"></SectionHeader>
          <SectionContent className="grid gap-4 sm:grid-cols-3">
            <Fact icon={ClipboardList} label="Measurements" value={`${readiness.received} received`} detail={`${readiness.outstanding} outstanding · ${readiness.overdue} overdue`} />
            <Fact icon={CalendarDays} label="Next review" value={patient.nextReviewDate ? new Date(`${patient.nextReviewDate}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "Not set"} detail="Clinician-entered date" />
            <Fact icon={Link2} label="Care team" value={`${relationships.length} connected`} detail="Active relationships only" />
          </SectionContent>
        </Section>
        <Section><SectionHeader heading="Since the previous review"></SectionHeader><SectionContent>{changed.length ? <div className="space-y-3">{changed.map((item) => <Section key={`${item.type}-${item.id}`} className="py-4"><div className="flex flex-wrap items-center gap-2"><Badge tone="info">{item.type}</Badge><span className="text-xs text-text-secondary">{displayDate(item.date)}</span></div><p className="mt-2 font-semibold capitalize">{item.title}</p><p className="mt-1 text-sm text-text-secondary">{item.detail}</p></Section>)}</div> : <EmptyState compact className="border-t-0" title="No new source records in this review window" description="New contributions will appear here with their dates and original sources." />}<p className="mt-4 text-xs text-text-secondary">This is a factual record summary. It does not infer causation or clinical meaning.</p></SectionContent></Section>
      </div>
      <Section>
        <SectionHeader heading="Evidence status"></SectionHeader>
        <SectionContent>
          <div className="rounded-xl bg-info-light p-4 text-sm text-info">
            No clinical interpretation has been generated. Parent and teacher responses remain separate, and outstanding responses are not plotted as results.
          </div>
          {readiness.missingInformants.length ? <p className="mt-4 rounded-xl border border-warning/20 bg-warning-light p-4 text-sm text-warning">Missing completed contribution: {readiness.missingInformants.join(", ")}.</p> : null}
          <div className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3"><Fact icon={ClipboardList} label="Medication" value={medication ? medication.medicationName : "Not recorded"} detail={medication ? medication.eventType.replaceAll("_", " ") : "No current status inferred"} /><Fact icon={CalendarDays} label="Physical health" value={latestPhysical ? displayDate(latestPhysical.observedOn) : "Not recorded"} detail="Raw values only" /><Fact icon={Link2} label="Goals" value={`${activeGoals.length} active`} detail="Family-defined or clinician-agreed" /></div>
            {visibleRequests.map((request) => (
              <div key={request.id} className="flex items-center justify-between gap-3 border-b border-divider pb-4 last:border-0">
                <div><p className="font-semibold text-text-primary">{request.displayName}</p><p className="mt-1 text-sm capitalize text-text-secondary">{request.respondent} · {request.instrumentVersion}</p></div>
                <Badge tone={request.status === "completed" ? "success" : ["issued", "pending", "in_progress", "overdue"].includes(request.status) ? "warning" : "neutral"}>{requestStatusLabel(request.status)}</Badge>
              </div>
            ))}
            {requests.length > 6 ? <Button variant="ghost" onClick={() => setShowAllRequests((current) => !current)}>{showAllRequests ? "Show fewer requests" : `Show all ${requests.length} requests`}</Button> : null}
          </div>
        </SectionContent>
      </Section>
    </div>
  );
}

function Fact({ icon: Icon, label, value, detail }: { icon: typeof ClipboardList; label: string; value: string; detail: string }) {
  return <Section className="py-data-row"><Icon className="h-5 w-5 text-primary" aria-hidden="true" /><LabelValueList columns={1} className="mt-field"><LabelValue label={label} detail={detail}>{value}</LabelValue></LabelValueList></Section>;
}

function Measures({ patientId }: { patientId: string }) {
  const { state, user, importEvidencePackage, importMeasurement } = useDemo();
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<"evidence" | "measurement" | null>(null);
  const requests = state.measurementRequests.filter((request) => request.patientId === patientId);
  const evidenceCount = state.evidenceImports.filter((item) => item.patientId === patientId).length;
  const measurementCount = state.measurementImports.filter((item) => item.patientId === patientId).length;
  async function runImport(kind: "evidence" | "measurement") {
    try {
      if (kind === "evidence") await importEvidencePackage(patientId, { ...syntheticEvidencePackage, subject: { ...syntheticEvidencePackage.subject, externalId: patientId } });
      else await importMeasurement(patientId, { ...syntheticMeasurementImport, subject: { ...syntheticMeasurementImport.subject, externalId: patientId } });
      setNotice(kind === "evidence" ? "Evidence Package imported and original package retained." : "Measurement imported with original responses retained.");
      setPreview(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Import failed.");
    }
  }
  return (
    <div className="space-y-6">
      <Section>
        <SectionHeader heading="Measurement requests"></SectionHeader>
        <SectionContent>
          <div className="mb-5 rounded-xl border border-warning/20 bg-warning-light p-4 text-sm text-warning"><strong>Interim instrument:</strong> SWAN and SNAP-5 retain separate identities, responses and scoring. Their results are never combined.</div>
          <div className="space-y-3">{requests.map((request) => <Section key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-semibold">{request.displayName}</p><p className="mt-1 text-sm capitalize text-text-secondary">{request.respondent} · version {request.instrumentVersion}</p></div><div className="text-right"><Badge tone={request.status === "completed" ? "success" : ["issued", "pending", "in_progress", "overdue"].includes(request.status) ? "warning" : "neutral"}>{requestStatusLabel(request.status)}</Badge><p className="mt-2 text-xs text-text-secondary">{request.dueLabel}</p></div></Section>)}</div>
        </SectionContent>
      </Section>
      <Section>
        <SectionHeader heading="Versioned synthetic imports"></SectionHeader>
        <SectionContent>
          <p className="text-sm text-text-secondary">The fixtures exercise contract validation, SHA-256 checksum verification, exact subject matching, idempotency, raw-source retention, and audit recording. They do not call Navigator or SNAP-5.</p>
          <div className="mt-4 flex flex-wrap gap-3"><Badge tone="info">{evidenceCount} Evidence Package</Badge><Badge tone="info">{measurementCount} measurement import</Badge></div>
          {notice ? <div role="status" className="mt-4 rounded-xl bg-info-light p-3 text-sm text-info">{notice}</div> : null}
          {preview ? <Section className="mt-5 py-5"><p className="text-xs font-semibold uppercase tracking-label text-primary">Import preview</p><h3 className="mt-2 text-lg font-semibold text-heading">{preview === "evidence" ? "Synthetic Evidence Package" : "Synthetic SWAN response fixture"}</h3><p className="mt-2 text-sm text-text-secondary">Schema 0.1, exact patient match required, SHA-256 checksum verified before submission, original source retained, duplicate-safe import.</p><div className="mt-4 flex gap-2"><Button onClick={() => void runImport(preview)}>Confirm import</Button><Button variant="ghost" onClick={() => setPreview(null)}>Cancel</Button></div></Section> : null}
          {user?.role === "clinician" && !preview ? <div className="mt-5 flex flex-wrap gap-3"><Button variant="secondary" onClick={() => setPreview("evidence")}>Preview Evidence Package fixture</Button><Button variant="secondary" onClick={() => setPreview("measurement")}>Preview SWAN response fixture</Button></div> : null}
          {user?.role !== "clinician" ? <p className="mt-5 text-sm text-text-secondary">Imports are limited to an authorised clinician.</p> : null}
        </SectionContent>
      </Section>
    </div>
  );
}

export function CareTeam({ patientId }: { patientId: string }) {
  const { state, user, createPatientInvitation, cancelPatientInvitation, revokePatientRelationship } = useDemo();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<CareRole>("guardian");
  const [deliveryConsentConfirmed, setDeliveryConsentConfirmed] = useState(false);
  const relationships = state.relationships.filter((relationship) => relationship.patientId === patientId && relationship.status === "active");
  const invitations = (state.patientInvitations ?? []).filter((invitation) => invitation.patientId === patientId && invitation.status === "pending");
  const canManage = state.relationships.some((relationship) => relationship.patientId === patientId && relationship.userId === user?.id && relationship.role === "lead_clinician" && relationship.status === "active");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !deliveryConsentConfirmed) return;
    void createPatientInvitation(patientId, email.trim(), displayName.trim(), role === "guardian" ? "guardian" : "clinician", new Date(Date.now() + 7 * 86400000).toISOString(), true).then(() => {
      setEmail(""); setDisplayName(""); setDeliveryConsentConfirmed(false);
    });
  }
  return <div className="grid gap-6 lg:grid-cols-2"><Section><SectionHeader heading="Care team"></SectionHeader><SectionContent><div className="space-y-3">{relationships.map((relationship) => <Section key={relationship.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-semibold">{relationship.displayName}</p><div className="mt-2 flex flex-wrap"><Badge tone="info" className="capitalize">{relationship.role.replaceAll("_", " ")}</Badge></div></div><div className="flex items-center gap-2"><Badge tone="success">Active</Badge>{canManage && relationship.role !== "lead_clinician" ? <Button variant="ghost" onClick={() => void revokePatientRelationship(patientId, relationship.userId, "Care team access revoked by the lead clinician")}>Revoke</Button> : null}</div></Section>)}</div>{invitations.length ? <div className="mt-5 border-t border-divider pt-4"><p className="text-sm font-semibold">Pending invitations</p><div className="mt-3 space-y-2">{invitations.map((invitation) => <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-muted p-3"><div><p className="text-sm font-semibold">{invitation.invitedDisplayName || invitation.invitedEmail}</p><div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary"><Badge tone="info" className="capitalize">{invitation.role}</Badge><span>· expires {new Date(invitation.expiresAt).toLocaleDateString("en-AU")}</span></div></div>{canManage ? <Button variant="ghost" onClick={() => void cancelPatientInvitation(invitation.id, "Invitation cancelled by the lead clinician")}>Cancel</Button> : null}</div>)}</div></div> : null}</SectionContent></Section>{canManage ? <Section><SectionHeader heading="Invite a care team member"></SectionHeader><SectionContent><form onSubmit={submit} className="space-y-4"><label className="block text-sm font-semibold">Name <span className="font-normal text-text-secondary">(optional)</span><Input className="mt-2" value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label><label className="block text-sm font-semibold">Email<Input className="mt-2" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label className="block text-sm font-semibold">Relationship<Select className="mt-2" value={role} onChange={(event) => setRole(event.target.value as CareRole)}><option value="guardian">Family or guardian</option><option value="clinician">Clinician</option></Select></label><p className="text-sm text-text-secondary">The invitation expires after seven days and grants access only to this patient after acceptance. Practice membership does not grant access.</p><label className="flex items-start gap-3 text-sm text-text-secondary"><Checkbox className="mt-1 h-4 w-4 accent-primary"  checked={deliveryConsentConfirmed} onChange={(event) => setDeliveryConsentConfirmed(event.target.checked)} required /><span>I confirm this person agreed to receive a Threadline invitation at this email address.</span></label><Button type="submit" disabled={!deliveryConsentConfirmed}><UserPlus className="h-4 w-4" aria-hidden="true" />Create and send invitation</Button></form></SectionContent></Section> : <Section><SectionContent className="flex gap-3 text-sm text-text-secondary"><ShieldCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />Only the designated lead clinician can change this care team.</SectionContent></Section>}</div>;
}

function Thread({ patientId }: { patientId: string }) {
  const { state } = useDemo();
  const events = state.timeline.filter((event) => event.patientId === patientId);
  return <Section><SectionHeader heading="Patient thread"></SectionHeader><SectionContent><RecordTimeline label="Patient thread records">{events.map((event) => <RecordTimelineEntry key={event.id} title={event.title} date={event.occurredOn} source={event.source}><p>{event.detail}</p></RecordTimelineEntry>)}</RecordTimeline></SectionContent></Section>;
}

export function Profile({ patientId }: { patientId: string }) {
  const { state, user, exportPatientRecord, preservePatientDocument, downloadPatientDocument } = useDemo();
  const [notice, setNotice] = useState<string | null>(null);
  const patient = state.patients.find(({ id }) => id === patientId)!;
  async function downloadExport() {
    try {
      const payload = await exportPatientRecord(patientId);
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `threadline-monitor-${patient.givenName.toLowerCase()}-synthetic-export.json`; anchor.click(); URL.revokeObjectURL(url);
      setNotice("Structured synthetic record exported and recorded in the audit trail.");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Unable to create the structured export."); }
  }
  async function preserveDocument(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=event.currentTarget;const data=new FormData(form);const file=data.get("document");if(!(file instanceof File)||!file.size){setNotice("Choose a PDF or text document.");return;}try{if(file.size>2_000_000)throw new Error("The document must be 2 MB or smaller.");if(!["application/pdf","text/plain"].includes(file.type))throw new Error("Only PDF and text documents are supported in this bounded synthetic workflow.");await preservePatientDocument({patientId,title:String(data.get("title")),classification:String(data.get("classification")),mimeType:file.type,originalFilename:file.name,contentBase64:await fileBase64(file),sourceDate:String(data.get("sourceDate"))||null,provenance:{source:"clinician_upload",syntheticOnly:true}});setNotice("Synthetic original preserved with checksum, classification and provenance.");form.reset();}catch(cause){setNotice(cause instanceof Error?cause.message:"Unable to preserve the document.");}}
  async function downloadDocument(documentId:string){try{const document=await downloadPatientDocument(documentId);const bytes=Uint8Array.from(atob(document.contentBase64),character=>character.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:document.mimeType}));const anchor=documentGlobal().createElement("a");anchor.href=url;anchor.download=document.originalFilename;anchor.click();URL.revokeObjectURL(url);}catch(cause){setNotice(cause instanceof Error?cause.message:"Unable to download the document.");}}
  const documents=(state.patientDocuments ?? []).filter((item)=>item.patientId===patientId);
  return <Section><SectionHeader><div className="flex flex-wrap items-center justify-between gap-3"><SectionHeading>Profile and authority</SectionHeading><Button variant="secondary" onClick={() => void downloadExport()}><Download className="h-4 w-4" />Export structured record</Button></div></SectionHeader><SectionContent><LabelValueList collapse={false} className="mb-6"><LabelValue label="Record type">{patient.label}</LabelValue><LabelValue label="Tracking mode"><span className="capitalize">{patient.mode.replaceAll("_", " ")}</span></LabelValue><LabelValue label="Authority model">Purpose-specific records</LabelValue><LabelValue label="Clinical status">Not clinically approved</LabelValue></LabelValueList><ConsentControls patientId={patientId} />{user?.role==="clinician"?<Disclosure className="mt-5 py-4"><summary>Preserved source documents</summary><div className="mt-4 space-y-2">{documents.map((item)=><div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-muted p-3"><div><p className="font-semibold">{item.title}</p><p className="mt-2 text-xs leading-6 text-text-secondary"><Badge tone="info">{item.classification.replaceAll("_"," ")}</Badge> · {item.originalFilename} · {item.byteLength} bytes · checksum {item.contentSha256.slice(0,12)}</p></div><Button variant="ghost" onClick={()=>void downloadDocument(item.id)}><Download className="h-4 w-4"/>Original</Button></div>)}</div><form onSubmit={preserveDocument} className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Document title<Input className="mt-2" name="title" required/></label><label className="text-sm font-semibold">Classification<Select name="classification" className="mt-2"><option value="source_evidence">Source evidence</option><option value="clinical_correspondence">Clinical correspondence</option><option value="school_document">School document</option><option value="family_document">Family document</option><option value="other">Other</option></Select></label><label className="text-sm font-semibold">Source date<Input className="mt-2" name="sourceDate" type="date"/></label><label className="text-sm font-semibold">Synthetic PDF or text file<Input className="mt-2" name="document" type="file" accept="application/pdf,text/plain" required/></label><Button type="submit" className="sm:col-span-2">Preserve original</Button></form><p className="mt-3 text-xs text-text-secondary">This bounded demonstrator accepts synthetic PDF or text files up to 2 MB. Originals are immutable and access is restricted to the clinical team.</p></Disclosure>:null}<p className="mt-4 text-xs text-text-secondary">The versioned export contains authorised structured records, provenance, reports and a document manifest. Creating it is audited.</p>{notice ? <p role="status" className="mt-3 rounded-xl bg-info-light p-3 text-sm text-info">{notice}</p> : null}</SectionContent></Section>;
}

async function fileBase64(file:File){const buffer=await file.arrayBuffer();let binary="";for(const byte of new Uint8Array(buffer))binary+=String.fromCharCode(byte);return btoa(binary);}
function documentGlobal(){return window.document;}
