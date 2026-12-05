import { CheckCircle2, ChevronRight, MessageSquarePlus } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import { familySharedReports } from "../domain/family-understanding";
import { authoritativeNextReviewDate } from "../domain/thread-chapters";
import { displayDate } from "../domain/longitudinal";
import { familyVisibleActions, familyVisibleRequests, storyDevelopments } from "../domain/story";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Select } from "../ui/input";
import { Disclosure } from "../ui/disclosure";
import { EmptyState, PageContainer, PageHeader, SectionHeading } from "../ui/section";
import { SectionNavigation } from "../ui/section-navigation";
import { RecordRow } from "../ui/record-row";
import { GoalExperience } from "./GoalExperience";
import { FamilyObservationForm, type FamilyObservationKind } from "./StoryRecord";
import { FamilyLayoutContext, FamilyNoteContext } from "./FamilyWorkspaceShell";
import { FamilyPicture, FamilyUnderstandingMeta, FamilyUnderstandingView } from "./FamilyUnderstandingView";
import { FamilyReviewSummaries } from "./FamilyReviewSummaries";
import { FamilyPrioritiesMeta, FamilyPrioritiesView } from "./FamilyPrioritiesView";
import { familyLocation, familySection, type FamilySection } from "./family-navigation";
import { FamilyStoryView, FamilyContributionList } from "./FamilyStoryView";
import { FamilySharingWorkspace } from "./FamilySharingWorkspace";
import { ResourceLibrary } from "./FamilyClinicianPanels";
import { FamilyMeasurementsMeta, FamilyMeasurementsView } from "./FamilyMeasurementsView";
import { FamilyQuestionnairesView } from "./FamilyQuestionnairesView";
import { FamilyOverview } from "./FamilyOverview";
import { FamilyDocumentLocker } from "./FamilyDocumentLocker";
import { FamilyAllChildren } from "./FamilyAllChildren";
import { FamilyReviewsPicture } from "./FamilySectionPictures";
import { homeLocation, locationHref, type AppLocation, type SharingSection } from "./app-navigation";
import { useDemo } from "./use-demo";

export type FamilyHomeProps = {
  onOpenPatient(patientId: string, panel?: "story" | "evidence" | "sharing"): void;
  onOpenQuestionnaire?(patientId: string, requestId: string): void;
  onOpenThread?(): void;
  location?: AppLocation;
  onLocationChange?(next: AppLocation): void;
};
const familyNavigation = [
  { value: "home", label: "Overview" },
  { value: "story", label: "Story" },
  { value: "questionnaires", label: "Questionnaires" },
  { value: "sharing", label: "Sharing" },
] as const;


export function ThreadlineFamilyHome({ onOpenPatient, onOpenQuestionnaire, location, onLocationChange }: FamilyHomeProps) {
  const demo = useDemo();
  const inFamilyShell = useContext(FamilyLayoutContext);
  const sharedNote = useContext(FamilyNoteContext);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [localSection, setLocalSection] = useState<FamilySection>("home");
  const [localNoteOpen, setLocalNoteOpen] = useState(false);
  const [localNotePresentation, setLocalNotePresentation] = useState<"inline" | "modal">("inline");
  const [localNoteKind, setLocalNoteKind] = useState<FamilyObservationKind>("observation");
  const noteOpen = inFamilyShell && sharedNote ? sharedNote.open : localNoteOpen;
  const notePresentation = inFamilyShell && sharedNote ? sharedNote.presentation : localNotePresentation;
  const noteKind = inFamilyShell && sharedNote ? sharedNote.initialKind : localNoteKind;
  const setNoteOpen = inFamilyShell && sharedNote ? sharedNote.setOpen : setLocalNoteOpen;
  const [summaryId, setSummaryId] = useState<string | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const section: FamilySection = location ? familySection(location) : localSection;
  const routedPatientId = location?.patientId ?? selectedPatientId ?? (demo.user ? demo.store.accessiblePatients(demo.state, demo.user)[0]?.id : undefined);
  useEffect(() => { if (!inFamilyShell || !sharedNote) setLocalNoteOpen(false); setSummaryId(null); }, [routedPatientId]);
  const previousSection = useRef(section);
  useEffect(() => {
    if (onLocationChange && previousSection.current !== section && !(["story", "reviews"].includes(section) && summaryId)) {
      const heading = section === "documents" ? content.current?.querySelector<HTMLElement>("h1") : content.current?.querySelector<HTMLElement>("h2") ?? (section === "resources" ? content.current?.closest(".family-home")?.querySelector<HTMLElement>("h1") : null);
      if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
      if (window.scrollY) window.scrollTo({ top: 0 });
    }
    previousSection.current = section;
  }, [section, onLocationChange, summaryId]);
  const user = demo.user;
  if (!user) return null;
  const patients = demo.store.accessiblePatients(demo.state, user);
  if (section === "all-children") return <FamilyAllChildren onLocationChange={onLocationChange} />;
  const patient = patients.find((item) => item.id === (location?.patientId ?? selectedPatientId)) ?? patients[0];
  if (!patient) return <PageContainer><PageHeader title="Begin with what matters today." /><EmptyState icon={MessageSquarePlus} title="No family record is connected yet" description="A child's record will appear here after you accept a patient invitation. Ask your care team for an invitation if you are expecting access." /></PageContainer>;

  if (section === "documents") return <PageContainer className="family-home family-doclocker-page"><div ref={content}><FamilyDocumentLocker key={`${user.id}:${patient.id}`} patientId={patient.id} /></div></PageContainer>;

  const relationship = demo.state.relationships.find((item) => item.patientId === patient.id && item.status === "active" && ["lead_clinician", "clinician"].includes(item.role));
  const hasDraft = (requestId: string) => demo.state.measurementSessions.some((item) => item.patientId === patient.id && item.requestId === requestId && item.contributorId === user.id && ["draft", "in_progress"].includes(item.status) && item.responses?.length > 0);
  const requests = familyVisibleRequests(demo.state.measurementRequests, patient.id).sort((a, b) => Number(hasDraft(b.id)) - Number(hasDraft(a.id)) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.id.localeCompare(b.id));
  const actions = familyVisibleActions(demo.state.actions, patient.id);
  const messages = demo.state.careCommunicationThreads.filter((item) => item.patientId === patient.id && item.status === "open").map((thread) => {
    const entries = demo.state.careCommunicationEntries.filter((entry) => entry.threadId === thread.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    const latestReceived = entries.filter((entry) => entry.authorId !== user.id).at(-1);
    const receipt = (demo.state.messageReadReceipts ?? []).find((item) => item.threadId === thread.id && item.userId === user.id);
    return { thread, entries, unread: Boolean(latestReceived && (!receipt || receipt.readThroughAt < latestReceived.createdAt)) };
  }).sort((a, b) => (b.entries.at(-1)?.createdAt ?? "").localeCompare(a.entries.at(-1)?.createdAt ?? ""));
  const unreadCount = messages.filter((item) => item.unread).length;
  const sharedReport = familySharedReports(demo.state, patient.id)[0];
  const nextReview = authoritativeNextReviewDate(patient);
  const taskCount = requests.length + actions.length;
  const latestContributions = storyDevelopments(demo.state, patient.id, "family").filter((item) => ["observation", "strength", "life"].includes(item.kind)).slice(0, 3);
  function destination(next: FamilySection, sharing: SharingSection = "messages"): AppLocation {
    if (next === "resources") return familyLocation(patient.id, "resources");
    if (inFamilyShell) return { ...familyLocation(patient.id, next), ...(next === "sharing" ? { sharingSection: sharing } : {}) };
    return next === "home" ? { ...homeLocation } : { ...homeLocation, patientId: patient.id, family: true, panel: next === "questionnaires" ? "evidence" : next === "sharing" ? "sharing" : "story", ...(next === "sharing" ? { sharingSection: sharing } : {}) };
  }
  function navigate(next: FamilySection, sharing: SharingSection = "messages") {
    setSummaryId(null);
    if (onLocationChange) onLocationChange(destination(next, sharing));
    else setLocalSection(next);
  }
  function openNote(presentation: "inline" | "modal" = "inline", initialKind: FamilyObservationKind = "observation") {
    if (inFamilyShell && sharedNote) sharedNote.openNote(presentation, initialKind);
    else { setLocalNotePresentation(presentation); setLocalNoteKind(initialKind); setLocalNoteOpen(true); }
  }
  function openSummary() { navigate(inFamilyShell ? "reviews" : "story"); setSummaryId(sharedReport?.id ?? null); }
  const navigation = familyNavigation.map((item) => ({ ...item, ...(onLocationChange ? { href: locationHref(destination(item.value)) } : {}), ...(item.value === "sharing" && unreadCount ? { badge: <Badge tone="warning" aria-label={`${unreadCount} unread ${unreadCount === 1 ? "message" : "messages"}`}>{unreadCount}</Badge> } : {}) }));

  const helpContent = <><p className="mt-3 max-w-prose text-sm leading-7 text-text-secondary">Threadline is not an emergency service and entries are not continuously monitored. Contact your treating clinician or GP if you have concerns, or call 000 in an emergency.</p><Button className="mt-3 -ml-3" variant="ghost" onClick={() => inFamilyShell && onLocationChange ? onLocationChange({ ...homeLocation, page: "settings", settingsSection: "permissions", settingsPatientId: patient.id }) : navigate("sharing", "permissions")}>Sharing and connections<ChevronRight className="size-4" aria-hidden="true" /></Button></>;
  return <PageContainer className={`family-home${section === "priorities" ? " family-priorities-page" : section === "questionnaires" ? " family-questionnaires-page" : ""}`}>
    <PageHeader
      title={section === "measurements" ? "See how things change over time." : section === "resources" ? "Resources" : section === "understanding" ? `A clear picture of how ${patient.givenName} is doing.` : section === "priorities" ? "Where to focus, and why." : section === "reviews" ? "A moment to look back, and ahead." : section === "story" && inFamilyShell ? `The story of ${patient.givenName}, so far.` : section === "questionnaires" && inFamilyShell ? `Prepare ${patient.givenName}'s questionnaires` : section === "sharing" && inFamilyShell ? "Keep everyone on the same page." : `${patient.givenName}'s Thread`}
      context={inFamilyShell ? `${section === "measurements" ? "Understanding · Assessment results" : section === "resources" ? "Resources · Shared information" : section === "home" ? "Your family workspace" : section === "understanding" ? "Your story · What's happening" : section === "priorities" ? "Priorities · What matters most" : section === "reviews" ? "Reviews · Together with your care team" : section === "story" ? "Story · The everyday moments" : section === "questionnaires" ? "Questionnaires · Your perspective" : "Sharing · Your connected care"}` : undefined}
      description={section === "measurements" ? <FamilyMeasurementsMeta patientId={patient.id} /> : section === "resources" ? "Governed links to authoritative general information." : section === "understanding" ? <FamilyUnderstandingMeta patientId={patient.id} /> : section === "priorities" ? <FamilyPrioritiesMeta patientId={patient.id} /> : section === "questionnaires" && inFamilyShell ? `Keep ${patient.givenName}'s questionnaires, saved answers and previous results together.` : <>Age {patient.age} · {relationship ? `Connected with ${relationship.displayName}` : "Independent family monitoring"}</>}
      actions={<>
        {!inFamilyShell && patients.length > 1 ? <label className="min-w-40 text-sm text-heading">Child<Select className="mt-2" value={patient.id} onChange={(event) => { setSelectedPatientId(event.target.value); setLocalSection("home"); setNoteOpen(false); setSummaryId(null); if (onLocationChange) onLocationChange({ ...homeLocation }); }}>{patients.map((item) => <option key={item.id} value={item.id}>{item.givenName}</option>)}</Select></label> : null}
        {(!noteOpen || (inFamilyShell && section === "home" && notePresentation === "modal")) && (!inFamilyShell || !["measurements", "understanding", "priorities", "questionnaires", "resources", "sharing"].includes(section)) ? <Button variant={taskCount ? "secondary" : "brand"} aria-haspopup={inFamilyShell && section === "home" ? "dialog" : undefined} aria-expanded={inFamilyShell && section === "home" ? undefined : false} aria-controls={inFamilyShell && section === "home" ? undefined : "family-note-composer"} onClick={() => openNote(inFamilyShell && section === "home" ? "modal" : "inline")}><MessageSquarePlus className="h-4 w-4" aria-hidden="true" />Add a note</Button> : null}
      </>}
    />
    <div id="family-note-composer" key={`note-${user.id}:${patient.id}`} className={noteOpen && notePresentation === "inline" ? "mb-8 max-w-2xl border-t border-divider pt-6" : undefined}>
      {noteOpen && notePresentation === "inline" ? <div className="mb-5"><h2 className="font-serif text-2xl text-heading">Add a note</h2><p className="mt-2 text-sm leading-6 text-text-secondary">Record something you noticed or something going well.</p></div> : null}
      {!inFamilyShell || !sharedNote || notePresentation === "inline" ? <FamilyObservationForm key={noteKind} patientId={patient.id} childName={patient.givenName} embedded open={noteOpen} onOpenChange={setNoteOpen} onBusyChange={inFamilyShell ? sharedNote?.setBusy : undefined} presentation={notePresentation} initialKind={noteKind} /> : null}
    </div>
    {!inFamilyShell ? <nav aria-label="Family navigation" className="family-bottom-navigation">
      <SectionNavigation<FamilySection> id="family-sections" label="Family views" items={navigation} value={section} onChange={navigate} mode={onLocationChange ? "links" : "tabs"} panelId="family-content" />
    </nav> : null}
    <div ref={content} id="family-content" role={onLocationChange ? "region" : "tabpanel"} aria-label={onLocationChange ? section === "measurements" ? "Understanding" : section === "understanding" ? "Your story" : familyNavigation.find((item) => item.value === section)?.label ?? section : undefined} aria-labelledby={onLocationChange ? undefined : `family-sections-${section}`} key={patient.id} className={inFamilyShell ? "family-page-content" : "mt-6 md:mt-8"}>
      {section === "measurements" ? <FamilyMeasurementsView key={patient.id} patientId={patient.id} onOpenStory={() => navigate("understanding")} /> : null}
      {section === "understanding" ? <FamilyUnderstandingView patientId={patient.id} summaryId={summaryId} onOpenSummary={openSummary} onAddNote={() => openNote("modal")} onAddStrength={() => openNote("modal", "strength")} onOpenStory={() => navigate("understanding")} onOpenPriorities={() => navigate("priorities")} onOpenResources={() => navigate("resources")} /> : null}
      {section === "priorities" ? <FamilyPrioritiesView onOpenQuestionnaire={(requestId) => onOpenQuestionnaire ? onOpenQuestionnaire(patient.id, requestId) : onOpenPatient(patient.id, "evidence")} helpContent={helpContent} key={patient.id} patientId={patient.id} onOpenStory={() => navigate("understanding")} onOpenReviews={() => navigate("reviews")} onOpenSharing={() => navigate("sharing", "messages")} /> : null}
      {section === "reviews" ? <section className="family-editorial-section family-reviews" aria-label="Your family reviews"><FamilyReviewsPicture patientId={patient.id} onOpenSummary={openSummary} />{sharedReport ? <FamilyReviewSummaries patientId={patient.id} openId={summaryId} /> : <EmptyState title="Your shared summaries will appear here" description="When your care team shares an approved summary, you can read it here and download a copy." />}</section> : null}
      {section === "home" && inFamilyShell ? <FamilyOverview patientId={patient.id} noteOpen={noteOpen} onAddNote={() => openNote("modal")}
        onOpenQuestionnaire={(requestId) => onOpenQuestionnaire ? onOpenQuestionnaire(patient.id, requestId) : onOpenPatient(patient.id, "evidence")}
        onOpenQuestionnaires={() => navigate("questionnaires")} onOpenUnderstanding={() => navigate("understanding")}
        onOpenSummary={openSummary} onOpenReviews={() => navigate("reviews")} onOpenMessages={() => navigate("sharing", "messages")} onOpenPriorities={() => navigate("priorities")} /> : null}
      {section === "home" && !inFamilyShell ? <div className="family-overview-layout">
        <section aria-labelledby="family-today" className="family-overview-tasks min-w-0">
          <header className="flex flex-wrap items-start justify-between gap-3 pb-5"><div><h2 id="family-today" className="font-serif text-2xl text-heading">To do</h2><p className="mt-2 text-sm leading-6 text-text-secondary">{taskCount ? `${taskCount} ${taskCount === 1 ? "thing" : "things"} to do for ${patient.givenName}.` : "You can add an update whenever something changes."}</p></div><Button variant="ghost" className="-mr-3" onClick={() => navigate("questionnaires")}>All questionnaires<ChevronRight className="size-4" aria-hidden="true" /></Button></header>
          {taskCount ? <ul aria-label="Your tasks" className="divide-y divide-divider border-y border-divider">
            {requests.map((request, index) => <li key={request.id} className="min-w-0 py-5">
              <RecordRow as="div" density="flush" title={request.displayName} badge={hasDraft(request.id) ? <Badge tone="warning">In progress</Badge> : request.status === "overdue" ? <Badge tone="warning">Overdue</Badge> : undefined}
                metadata={<><span>Questionnaire</span><span aria-hidden="true">·</span>{request.dueDate ? <time dateTime={request.dueDate}>Due {displayDate(request.dueDate)}</time> : <span>{request.dueLabel}</span>}</>}
                description={hasDraft(request.id) ? "Pick up from your saved answers." : undefined}
                actions={<Button variant={index === 0 ? "brand" : "secondary"} aria-label={`${hasDraft(request.id) ? "Continue" : "Open"} ${request.displayName}`} onClick={() => onOpenQuestionnaire ? onOpenQuestionnaire(patient.id, request.id) : onOpenPatient(patient.id, "evidence")}>{hasDraft(request.id) ? "Continue" : "Open questionnaire"}</Button>} />
            </li>)}
            {actions.map((action) => <li key={action.id} className="min-w-0 py-5">
              <RecordRow as="div" density="flush" title={action.title} metadata={action.dueLabel || undefined} description={action.detail} actions={<Button variant="secondary" onClick={() => navigate(inFamilyShell ? "understanding" : "story")}>{inFamilyShell ? "View your story" : "Open story"}</Button>} />
            </li>)}
          </ul> : <EmptyState icon={CheckCircle2} title="Nothing needs your attention today" description="New questionnaires and tasks will appear here. You can still record something you noticed or something going well." action={!noteOpen ? <Button onClick={() => openNote()}><MessageSquarePlus className="size-4" aria-hidden="true" />Add an update</Button> : undefined} />}
          {inFamilyShell ? <FamilyPicture compact patientId={patient.id} onOpenSummary={openSummary} onAddNote={() => openNote()} /> : null}
          <section aria-labelledby="family-recent" className="mt-8">
            <header className="flex flex-wrap items-center justify-between gap-3"><SectionHeading id="family-recent">Recent updates</SectionHeading><Button variant="ghost" className="-mr-3" onClick={() => navigate(inFamilyShell ? "understanding" : "story")}>{inFamilyShell ? "View your story" : "View story"}<ChevronRight className="size-4" aria-hidden="true" /></Button></header>
            {latestContributions.length ? <FamilyContributionList items={latestContributions} label="Recent updates" /> : <EmptyState compact icon={MessageSquarePlus} title="Start with something you noticed" description="Your everyday observations and things going well will appear here with their dates and sources." />}
          </section>
        </section>

        <aside aria-label="Care team and goals" className="family-overview-support min-w-0 space-y-8">
          <section aria-labelledby="family-next">
            <header className="pb-5"><h2 id="family-next" className="font-serif text-2xl text-heading">What comes next</h2></header>
            <div className="border-t border-divider pt-5"><p className="font-semibold leading-6 text-heading">{nextReview ? `Next review on ${displayDate(nextReview)}` : relationship ? "Your care team has not recorded a next review date." : "Connect with a care team when you are ready."}</p><p className="mt-3 text-sm leading-6 text-text-secondary">{sharedReport ? `A family summary was shared on ${displayDate(sharedReport.sharedAt ?? sharedReport.approvedAt ?? sharedReport.createdAt)}.` : "No approved family summary has been shared with you."}</p>{sharedReport ? <Button className="mt-4" variant="secondary" onClick={openSummary}>Open shared summary</Button> : null}</div>
          </section>
          <section aria-labelledby="family-inbox" className="border-t border-divider pt-6"><SectionHeading id="family-inbox">Messages</SectionHeading>{messages.length ? <><p className="mt-3 font-semibold leading-6 text-heading">{unreadCount ? `${unreadCount} unread ${unreadCount === 1 ? "message" : "messages"}` : "You're up to date"}</p><p className="mt-2 text-sm leading-6 text-text-secondary">{messages[0].thread.subject}</p><Button className="mt-3 -ml-3" variant="ghost" onClick={() => navigate("sharing", "messages")}>{unreadCount ? "Read messages" : "Open messages"}<ChevronRight className="size-4" aria-hidden="true" /></Button></> : <><p className="mt-3 text-sm leading-6 text-text-secondary">No messages yet. Keep questions and clarifications together with your care team.</p><Button className="mt-3 -ml-3" variant="ghost" onClick={() => navigate("sharing", "messages")}>Open messages<ChevronRight className="size-4" aria-hidden="true" /></Button></>}</section>
          <GoalExperience key={patient.id} patientId={patient.id} compact appearance="overview" />
        </aside>

      </div> : null}
      {section === "story" ? <FamilyStoryView key={patient.id} patientId={patient.id} summaryId={summaryId} onAddNote={() => openNote()} /> : null}
      {section === "questionnaires" ? <FamilyQuestionnairesView helpContent={helpContent} key={patient.id} patientId={patient.id} requestId={location?.requestId} section={location ? location.evidenceSection === "history" ? "history" : "requests" : undefined} onSectionChange={onLocationChange ? (evidenceSection) => onLocationChange({ ...destination("questionnaires"), evidenceSection: evidenceSection === "history" ? "history" : undefined }) : undefined} onShowAll={() => navigate("questionnaires")} onOpenRequest={(requestId) => onOpenQuestionnaire ? onOpenQuestionnaire(patient.id, requestId) : onOpenPatient(patient.id, "evidence")} /> : null}
      {section === "resources" ? <ResourceLibrary key={patient.id} patientId={patient.id} appearance="page" showHeader={false} /> : null}
      {section === "sharing" ? <FamilySharingWorkspace key={patient.id} patientId={patient.id} /> : null}
    </div>
    {section !== "priorities" && section !== "questionnaires" ? <Disclosure className="mt-10" aria-label="Help and safety"><summary>Help and safety</summary>{helpContent}</Disclosure> : null}
  </PageContainer>;
}
