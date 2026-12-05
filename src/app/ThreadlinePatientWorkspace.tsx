import { LabelValue, LabelValueList } from "../ui/label-value";
import { Disclosure } from "../ui/disclosure";
import { DividerList, EmptyState, PageContainer, PageHeader, SectionHeading } from "../ui/section";
import { SectionNavigation } from "../ui/section-navigation";
import { SideMenuLayout } from "../ui/side-menu-layout";
import { ArrowLeft, ChevronDown, ChevronRight, MessageSquareText, SlidersHorizontal } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { sentenceLabel } from "../domain/story";
import { authoritativeNextReviewDate, clinicianPrimaryAction, duePhysicalChecks } from "../domain/thread-chapters";
import { displayDate } from "../domain/longitudinal";
import { pendingCareSetupItems } from "../domain/care-setup";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { RecordText } from "../ui/record-timeline";
import { ThreadLine } from "../ui/thread-line";
import { ClinicalReviewWorkflow } from "./ClinicalReviewWorkflow";
import { ReviewsPanel } from "./ReviewsPanel";
import { ConnectedProductsPanel } from "./ConnectedProductsPanel";
import { ConsentControls } from "./ConsentControls";
import { CareCommunication, ResourceLibrary } from "./FamilyClinicianPanels";
import { GoalExperience } from "./GoalExperience";
import { OverviewLatest } from "./OverviewLatest";
import { CareSetupNotice } from "./CareSetupNotice";
import { OverviewCareSetup } from "./OverviewCareSetup";
import { CareWorkspace, type CareEntry } from "./CareWorkspace";
import { PatientEvidencePanel } from "./PatientEvidencePanel";
import { RequestMeasureAction } from "./RequestMeasureAction";
import { type RecordKind, RecordSheet } from "./RecordSheet";
import { EarlierChapters, CurrentStoryChapter } from "./StoryRecord";
import { ActionMenu } from "../ui/action-menu";
import { homeLocation, locationHref, type CareSection, type RecordSection, type SharingSection, type WorkspaceLocation } from "./app-navigation";
import { threadContributions, threadSummary } from "../domain/thread-experience";
import { useDemo } from "./use-demo";

type Panel = RecordSection;
const tabs: { key: Panel; label: string }[] = [
  { key: "overview", label: "Overview" }, { key: "story", label: "Story" },
  { key: "care", label: "Care" }, { key: "evidence", label: "Evidence" }, { key: "reports", label: "Reviews" },
  { key: "sharing", label: "Sharing" },
];

export function ThreadlinePatientWorkspace({ patientId, initialPanel = "story", onBack, location, onLocationChange }: {
  patientId: string; initialPanel?: "story" | "evidence"; onBack(): void;
  location?: WorkspaceLocation; onLocationChange?(next: Partial<WorkspaceLocation>): void;
}) {
  const { state, store, user } = useDemo();
  const [local, setLocal] = useState<WorkspaceLocation>({ panel: initialPanel === "evidence" ? "evidence" : "overview", careSection: "records", reviewOpen: false });
  const [recordKind, setRecordKind] = useState<RecordKind | null>(null);
  const [careEntry, setCareEntry] = useState<CareEntry | null>(null);
  const [setupCompleted, setSetupCompleted] = useState(false);
  const careSetupTrigger = useRef<HTMLButtonElement>(null);
  const [clientActionsOpen, setClientActionsOpen] = useState(false);
  const clientActionsId = useId();
  const view = location ?? local;
  const navigate = (next: Partial<WorkspaceLocation>) => onLocationChange ? onLocationChange(next) : setLocal((current) => ({ ...current, ...next }));
  if (!user) return null;
  const patient = store.patientForUser(state, patientId);
  if (view.reviewOpen) return <ClinicalReviewWorkflow patientId={patientId} onClose={() => navigate({ reviewOpen: false, panel: "reports" })} />;
  const primary = clinicianPrimaryAction(state, patientId);
  const pendingSetup = pendingCareSetupItems(state, patientId);
  const strengths = state.strengthReflections.filter((item) => item.patientId === patientId).sort((a, b) => b.observedOn.localeCompare(a.observedOn)).slice(0, 3);
  const relationship = state.relationships.filter((item) => item.patientId === patientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const active = relationship.find((item) => item.status === "active" && ["lead_clinician", "clinician"].includes(item.role));
  const previous = relationship.find((item) => item.status === "revoked" && ["lead_clinician", "clinician"].includes(item.role));
  const href = (panel: Panel) => locationHref({ ...homeLocation, ...view, patientId, page: "patients", panel, careSection: panel === "care" ? "records" : view.careSection, reviewOpen: false });
  const selectPanel = (panel: Panel) => { setSetupCompleted(false); navigate({ panel, careSection: panel === "care" ? "records" : view.careSection, reviewOpen: false }); };
  const careActions: { label: string; section: CareSection; entry: CareEntry }[] = [
    { label: "Medication event", section: "treatment", entry: { type: "record", kind: "medication" } },
    { label: "Intervention", section: "interventions", entry: { type: "record", kind: "intervention" } },
    { label: "Service or support activity", section: "interventions", entry: { type: "record", kind: "care_activity" } },
    { label: "Physical health record", section: "physical", entry: { type: "record", kind: "physical" } },
    { label: "Tolerability observation", section: "tolerability", entry: { type: "record", kind: "tolerability" } },
    { label: "Sleep observation", section: "sleep", entry: { type: "participation", kind: "sleep" } },
    { label: "Sleep diary night", section: "sleep", entry: { type: "participation", kind: "sleep_diary" } },
    { label: "Child's contribution", section: "child", entry: { type: "participation", kind: "child_contribution" } },
    { label: "Goal", section: "goals", entry: { type: "goal", kind: "create" } },
    { label: "Clinical information", section: "clinical", entry: { type: "record", kind: "clinical" } },
    { label: "Clinical review marker", section: "records", entry: { type: "record", kind: "review_marker" } },
  ];
  const recordActions = [
    { label: "Observation", onSelect: () => setRecordKind("observation") },
    ...careActions.map((action) => ({ label: action.label, onSelect: () => {
      navigate({ panel: "care", careSection: action.section, reviewOpen: false });
      setCareEntry(action.entry);
    } })),
  ];
  const clientActions = <>
        <ActionMenu key={`${view.panel}-${view.careSection}`} label="Add care record" actions={recordActions} variant="brand" alignToContainer />
        <RequestMeasureAction key={patientId} patientId={patientId} handleNavigatorReturn />
        {primary && primary.kind !== "review" ? <Button variant="secondary" onClick={() => selectPanel(primary.kind === "shared" ? "evidence" : "overview")}>{primary.label}</Button> : null}
        <Button ref={careSetupTrigger} variant="secondary" aria-haspopup="dialog" onClick={() => navigate({ panel: "care", careSection: "setup", reviewOpen: false })}><SlidersHorizontal className="size-4" aria-hidden="true" />Care setup</Button>
  </>;
  return <PageContainer className={view.panel === "sharing" ? "py-4 md:py-8" : undefined}>
    <Button variant="ghost" className="-ml-3" onClick={onBack}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to Clients</Button>
    <PageHeader className={view.panel === "sharing" ? "mt-3 pb-4 md:pb-6" : "mt-3"} title={patient.givenName}
      description={<div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p>Age {patient.age}{strengths.length ? ` · ${strengths.map((item) => item.reflection).join(" · ")}` : ""}</p>
        {active ? <p>With you since {displayDate(active.createdAt)}{previous ? ` · ${previous.displayName}'s access ended ${displayDate(previous.createdAt)}` : ""}</p> : null}
      </div>}
      actions={view.panel === "sharing" ? <div className="min-w-0">
        <Button variant="secondary" className="md:hidden" aria-expanded={clientActionsOpen} aria-controls={clientActionsId} onClick={() => setClientActionsOpen((open) => !open)}>Client actions<ChevronDown className="size-4" aria-hidden="true" /></Button>
        <div id={clientActionsId} className={`flex-wrap items-center gap-3 md:mt-0 md:flex ${clientActionsOpen ? "mt-3 flex" : "hidden"}`}>{clientActions}</div>
      </div> : clientActions}
      navigation={<><SectionNavigation className="mt-5" label="Record section" items={tabs.map((tab) => ({ value: tab.key, label: tab.label, href: href(tab.key) }))} value={view.panel} onChange={selectPanel} compactAt="md" />{view.panel === "overview" && pendingSetup.length > 0 ? <CareSetupNotice pendingItems={pendingSetup} className="lg:hidden" onContinue={() => navigate({ panel: "care", careSection: "setup", reviewOpen: false })} /> : null}</>}
    />
    <div>
      {view.panel === "overview" ? <Overview patientId={patientId} onOpen={selectPanel} onOpenGoals={() => navigate({ panel: "care", careSection: "goals", reviewOpen: false })} onOpenQuestionnaires={() => navigate({ panel: "evidence", evidenceSection: "requests", reviewOpen: false })} onOpenReviews={() => navigate({ panel: "reports", reviewOpen: false })} onOpenPhysical={() => navigate({ panel: "care", careSection: "physical", reviewOpen: false })} onSetUpMonitoring={() => { navigate({ panel: "care", careSection: "setup", reviewOpen: false }); setCareEntry({ type: "plan" }); }} onReviewParticipation={() => { navigate({ panel: "care", careSection: "setup", reviewOpen: false }); setCareEntry({ type: "participation", kind: "child_settings" }); }} pendingSetup={pendingSetup} setupCompleted={setupCompleted} onAddObservation={() => setRecordKind("observation")} /> : null}
      {view.panel === "care" ? <CareWorkspace patientId={patientId} onViewQuestionnaires={() => navigate({ panel: "evidence", evidenceSection: "requests", reviewOpen: false })} onSetupComplete={() => { setSetupCompleted(true); navigate({ panel: "overview", careSection: "records", reviewOpen: false }); }} section={view.careSection} onNavigate={(careSection) => navigate({ careSection })} externalEntry={careEntry} onEntryConsumed={() => setCareEntry(null)} setupReturnFocusRef={careSetupTrigger} emptyRecordAction={<ActionMenu label="Add first care record" actions={recordActions} variant="brand" alignToContainer />} /> : null}
      {view.panel === "evidence" ? <PatientEvidencePanel patientId={patientId} section={view.evidenceSection} onSectionChange={(evidenceSection) => navigate({ evidenceSection })} /> : null}
      {view.panel === "story" ? <Story patientId={patientId} emptyAction={<ActionMenu label="Add first contribution" actions={recordActions} variant="brand" alignToContainer />} /> : null}
      {view.panel === "sharing" ? <Sharing patientId={patientId} section={view.sharingSection ?? "messages"} onNavigate={(sharingSection) => navigate({ sharingSection })} /> : null}
      {view.panel === "reports" ? <ReviewsPanel patientId={patientId} onOpenReview={() => navigate({ panel: "reports", reviewOpen: true })} /> : null}
    </div>
    {recordKind ? <RecordSheet patientId={patientId} kind={recordKind} onClose={() => setRecordKind(null)} /> : null}
  </PageContainer>;
}

function Overview({ patientId, onOpen, onOpenGoals, onOpenQuestionnaires, onOpenReviews, onOpenPhysical, onSetUpMonitoring, onReviewParticipation, pendingSetup, setupCompleted, onAddObservation }: { patientId: string; onOpen(panel: Panel): void; onOpenGoals(): void; onOpenQuestionnaires(): void; onOpenReviews(): void; onOpenPhysical(): void; onSetUpMonitoring(): void; onReviewParticipation(): void; pendingSetup: string[]; setupCompleted: boolean; onAddObservation(): void }) {
  const { state } = useDemo();
  const completionMessage = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (setupCompleted) completionMessage.current?.focus(); }, [setupCompleted]);
  const patient = state.patients.find((item) => item.id === patientId)!;
  const reviews = state.clinicalReviews.filter((item) => item.patientId === patientId).sort((a, b) => b.reviewedOn.localeCompare(a.reviewedOn));
  const nextReview = authoritativeNextReviewDate(patient);
  const requests = state.measurementRequests.filter((item) => item.patientId === patientId && !["completed", "cancelled", "expired"].includes(item.status));
  const next = requests.sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"))[0];
  const physical = duePhysicalChecks(state, patientId)[0];
  const observations = [
    ...state.everydayObservations.filter((item) => item.patientId === patientId).map((item) => ({ id: `observation-${item.id}`, kind: "Observation", date: item.observationDate, text: item.observation, by: item.informant })),
    ...state.strengthReflections.filter((item) => item.patientId === patientId).map((item) => ({ id: `strength-${item.id}`, kind: sentenceLabel(item.category), date: item.observedOn, text: item.reflection, by: item.informant })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  const contributions = threadContributions(state, patientId);
  const multiPeriod = state.relationships.filter((item) => item.patientId === patientId && ["lead_clinician", "clinician"].includes(item.role)).length > 1 || reviews.length > 1;

  return <div className="space-y-7">
    {setupCompleted && pendingSetup.length === 0 ? <p ref={completionMessage} role="status" tabIndex={-1} className="text-sm font-semibold text-success">Care setup complete.</p> : null}
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-7 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0">
        <GoalExperience patientId={patientId} compact appearance="overview" readOnly allowCreate={false} onViewAll={onOpenGoals} />
        <section aria-labelledby="overview-observations-heading" className="min-w-0 border-t border-divider pt-6">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="overview-observations-heading" className="font-serif text-2xl text-heading">What people notice</h2>
            <Button variant="ghost" onClick={() => onOpen("story")}>View story</Button>
          </header>
          {observations.length ? <DividerList className="mt-1">
            {observations.map((item) => <article key={item.id} className="py-5 last:pb-0">
              <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Badge tone="info">{item.kind}</Badge>
                <span className="text-xs text-text-secondary">{sentenceLabel(item.by)}</span>
                <time dateTime={item.date} className="ml-auto text-xs text-text-secondary">{displayDate(item.date)}</time>
              </header>
              <RecordText className="mt-3 max-w-prose">{item.text}</RecordText>
            </article>)}
          </DividerList> : <EmptyState compact className="border-t-0" icon={MessageSquareText} title="No observations or strengths yet" description="Record something noticed in everyday life. Each observation keeps the date and the person reporting." action={<Button onClick={onAddObservation}>Record an observation</Button>} />}
        </section>
        {multiPeriod ? <section aria-label="Contribution overview" className="border-t border-divider pt-6"><ThreadLine contributions={contributions} size="strip" /><p className="mt-2 text-sm font-semibold text-heading">{threadSummary(contributions)}</p><p className="mt-1 text-xs text-text-secondary">Each mark shows that something was recorded. It is not a measure of progress.</p></section> : null}
        <OverviewLatest patientId={patientId} onOpenEvidence={() => onOpen("evidence")} />
      </div>
      <aside aria-label="Care overview" className="min-w-0 border-t border-divider pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
        <section aria-labelledby="overview-care-heading">
          <header className="flex flex-col gap-6">
            <div className="min-w-0 space-y-1">
              <SectionHeading id="overview-care-heading">{reviews[0] ? "Continuing care" : "Current care chapter"}</SectionHeading>
              {reviews[0] ? <p className="text-sm text-text-secondary">Since the review on <time dateTime={reviews[0].reviewedOn}>{displayDate(reviews[0].reviewedOn)}</time></p> : null}
            </div>
            <OverviewCareSetup patientId={patientId} pendingItems={pendingSetup} onSetUpMonitoring={onSetUpMonitoring} onReviewParticipation={onReviewParticipation} />
          </header>
          <section aria-label="Care activity" className="mt-6 border-t border-divider pt-6">
            <SectionHeading level={3} variant="section" className="mb-4">Coming up</SectionHeading>
            {physical ? <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm"><p className="font-semibold text-warning">Physical check due: {physical.label} · <time dateTime={physical.dueOn}>{displayDate(physical.dueOn)}</time></p><Button variant="ghost" className="px-0" onClick={onOpenPhysical}>View physical health<ChevronRight className="size-4" aria-hidden="true" /></Button></div> : null}
            <LabelValueList columns={1} className="min-w-0">
              <LabelValue className="min-w-0" label="Questionnaires" actions={<><Button variant="ghost" className="mt-1 px-0" onClick={onOpenQuestionnaires}>View questionnaires<ChevronRight className="size-4" aria-hidden="true" /></Button></>}>{requests.length ? `${requests.length} questionnaire${requests.length === 1 ? "" : "s"} open` : "No open questionnaires"}</LabelValue>
              <LabelValue className="min-w-0 border-t border-divider pt-4" label="Next questionnaire">{next?.displayName ?? "No questionnaire scheduled"}{next ? <p className="mt-1 text-sm leading-6 text-text-secondary">{next.dueDate ? <>Due <time dateTime={next.dueDate}>{displayDate(next.dueDate)}</time></> : next.dueLabel}</p> : null}</LabelValue>
              <LabelValue className="min-w-0 border-t border-divider pt-4" label="Next review" actions={<><Button variant="ghost" className="mt-1 px-0" onClick={onOpenReviews}>View reviews<ChevronRight className="size-4" aria-hidden="true" /></Button></>}>{nextReview ? <time dateTime={nextReview}>{displayDate(nextReview)}</time> : "No review date recorded"}</LabelValue>
            </LabelValueList>
          </section>
        </section>
      </aside>
    </div>
  </div>;
}

function Story({ patientId, emptyAction }: { patientId: string; emptyAction: ReactNode }) {
  const { state } = useDemo();
  const contributions = threadContributions(state, patientId);
  return <div className="space-y-6"><CurrentStoryChapter patientId={patientId} emptyAction={emptyAction} /><EarlierChapters state={state} patientId={patientId} audience="clinician" /><Disclosure className="py-5"><summary>Contribution overview</summary><div className="mt-4"><ThreadLine contributions={contributions} size="strip" /><p className="mt-2 text-sm text-heading">{threadSummary(contributions)}</p><p className="mt-1 text-xs text-text-secondary">The markers illustrate the most recent {Math.min(12, contributions.length)} contributions. Shape and spacing do not show elapsed time or clinical progress. The dated chapters contain the record.</p></div></Disclosure></div>;
}

const sharingItems: { key: SharingSection; label: string }[] = [
  { key: "messages", label: "Messages" }, { key: "resources", label: "Resources" },
  { key: "connections", label: "Connected products" }, { key: "permissions", label: "Permissions" },
];
function Sharing({ patientId, section, onNavigate }: { patientId: string; section: SharingSection; onNavigate(section: SharingSection): void }) {
  return <SideMenuLayout title="Sharing" showTitle={false} showGroupLabels={false} contentLabel="Sharing content" value={section} onChange={onNavigate} groups={[{
    label: "Client sharing", navigationLabel: "Sharing section",
    items: sharingItems.map((item) => ({ value: item.key, label: item.label, href: locationHref({ ...homeLocation, page: "patients", patientId, panel: "sharing", sharingSection: item.key }) })),
  }]}>
    {section === "messages" ? <CareCommunication patientId={patientId} appearance="page" /> : null}
    {section === "resources" ? <ResourceLibrary patientId={patientId} appearance="page" /> : null}
    {section === "connections" ? <ConnectedProductsPanel patientId={patientId} appearance="page" /> : null}
    {section === "permissions" ? <ConsentControls patientId={patientId} appearance="page" /> : null}
  </SideMenuLayout>;
}
