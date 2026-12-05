import { FamilyChoiceButton } from "../ui/family";
import { ArrowRight, ChevronRight, ClipboardList, Clock3, Info, Pause, Target } from "lucide-react";
import { useState, type ReactNode } from "react";
import { familyPriorities, goalTrackingLabel, goalUpdateAuthor, type FamilyPriority } from "../domain/family-priorities";
import { displayDate } from "../domain/longitudinal";
import { displayGoalProgress } from "../domain/thread-chapters";
import { Button } from "../ui/button";
import { Disclosure } from "../ui/disclosure";
import { EmptyState, SectionHeading } from "../ui/section";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { Modal, ModalActions } from "../ui/modal";
import { RecordTimeline, RecordTimelineEntry } from "../ui/record-timeline";
import { RecordRow } from "../ui/record-row";
import { CareGoalStatusForm } from "./CareGoalStatusForm";
import { GoalCreate, GoalUpdate } from "./GoalExperience";
import { useDemo } from "./use-demo";
import { FamilySectionLabel } from "../ui/family/surface";
import { FamilyTaskSection } from "./FamilyTaskSection";
import { FamilyPrioritiesPicture } from "./FamilySectionPictures";

export function FamilyPrioritiesMeta({ patientId }: { patientId: string }) {
  const { state } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId);
  const { updatedAt } = familyPriorities(state, patientId);
  return <span className="family-page-meta">{updatedAt ? <span><Clock3 aria-hidden="true" />Updated {displayDate(updatedAt)}</span> : null}<span><Info aria-hidden="true" />Built from {patient?.givenName}'s goals and updates</span></span>;
}

type GoalDialog = { type: "create" } | { type: "update" | "status" | "history"; goalId: string };
type Connection = "priorities" | "story" | "reviews" | "care-team";

const connections = [
  { id: "priorities", label: "Your priorities", kicker: "What matters to you", title: "Start with a difference you want to see.", description: "A small, everyday goal can give your family something concrete to work towards. Keep it in your own words, and record what changes along the way.", action: "Set a goal", image: "strength-creativity.jpg" },
  { id: "story", label: "Everyday updates", kicker: "From day to day", title: "Small moments belong in the bigger picture.", description: "Your family's notes and dated goal updates stay together in Your story. Look back at what happened, what felt different and what you want to discuss.", action: "Open your story", image: "strength-flow.jpeg" },
  { id: "reviews", label: "Shared reviews", kicker: "Time to reflect", title: "Bring what matters into the next conversation.", description: "Read the approved summaries your care team has shared with your family, with the original dates and agreed next steps kept alongside them.", action: "See progress reviews", image: "strength-rhythm.jpeg" },
  { id: "care-team", label: "Care team", kicker: "Keep in touch", title: "Keep your questions close to your care.", description: "Use your family's shared messages to keep questions and clarifications together with your connected care team.", action: "Open messages", image: "strength-flow.jpeg" },
] as const;

export function FamilyPrioritiesView({ patientId, onOpenStory, onOpenReviews, onOpenSharing, onOpenQuestionnaire, helpContent }: { patientId: string; onOpenQuestionnaire?(requestId: string): void; helpContent?: ReactNode; onOpenStory(): void; onOpenReviews(): void; onOpenSharing(): void }) {
  const { state } = useDemo();
  const picture = familyPriorities(state, patientId);
  const [dialog, setDialog] = useState<GoalDialog | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [connection, setConnection] = useState<Connection>("priorities");
  const selectedPriority = dialog && dialog.type !== "create" ? picture.goals.find((item) => item.goal.id === dialog.goalId) : undefined;
  const selectedGoal = selectedPriority?.goal;
  const selectedConnection = connections.find((item) => item.id === connection)!;
  function saved(message: string) { setNotice(message); setDialog(null); }
  function openConnection() {
    if (connection === "priorities") setDialog({ type: "create" });
    else if (connection === "story") onOpenStory();
    else if (connection === "reviews") onOpenReviews();
    else onOpenSharing();
  }
  return <div className="family-priorities">
    <FamilyPrioritiesPicture patientId={patientId} onSetGoal={() => setDialog({ type: "create" })} />

    <section tabIndex={-1} className="family-priority-section" aria-labelledby="family-priority-title">
      <FamilySectionLabel>Goals</FamilySectionLabel><div className="family-priority-section-heading"><SectionHeading id="family-priority-title">What your family is working towards.</SectionHeading></div>
      {notice ? <p role="status" className="family-priority-notice">{notice}</p> : null}
      {picture.current.length ? <div className="family-priority-timeline">{picture.current.map((item) => <PriorityRow key={item.goal.id} item={item} onUpdate={() => setDialog({ type: "update", goalId: item.goal.id })} onViewUpdates={() => setDialog({ type: "history", goalId: item.goal.id })} />)}</div> : <EmptyState icon={Target} title="Start with something that matters to your family" description="A goal can be a small change in everyday life, something to work towards or something you would like to notice more of." action={<Button onClick={() => setDialog({ type: "create" })}>Set a goal</Button>} />}
    <Disclosure className={picture.current.length ? "border-t-0" : undefined} open={archiveOpen} onToggle={(event) => setArchiveOpen(event.currentTarget.open)}>
      <summary>Paused and earlier goals ({picture.goals.filter(item => item.status !== "active").length})</summary>
      {archiveOpen ? <div className="space-y-4 pt-5"><p className="text-sm text-text-secondary">Your previous goals and updates stay here. Open a goal to resume or restart it.</p>{picture.goals.filter(item => item.status !== "active").map(item => <RecordRow key={item.goal.id} title={item.goal.title} metadata={item.status} actions={<Button variant="secondary" onClick={() => setDialog({ type: "history", goalId: item.goal.id })}>View goal and updates</Button>} />)}{!picture.goals.some(item => item.status !== "active") ? <p>No paused or earlier goals yet.</p> : null}</div> : null}
    </Disclosure>
    </section>




    {onOpenQuestionnaire ? <FamilyTaskSection patientId={patientId} onOpenQuestionnaire={onOpenQuestionnaire} /> : null}

    <section className="family-priority-connections" aria-labelledby="family-priority-connections-title"><FamilySectionLabel>How these connect</FamilySectionLabel><SectionHeading id="family-priority-connections-title">One connected family story.</SectionHeading><div className="family-priority-connection-list" role="group" aria-label="Explore your connected story">{connections.map((item) => <FamilyChoiceButton key={item.id} selected={connection === item.id} aria-controls="family-priority-insight" onClick={() => setConnection(item.id)}>{item.label}</FamilyChoiceButton>)}</div>
      <div className="family-priority-insight" id="family-priority-insight" role="region" aria-label="Connected story detail" aria-live="polite"><div><FamilySectionLabel>{selectedConnection.kicker}</FamilySectionLabel><SectionHeading level={3}>{selectedConnection.title}</SectionHeading><p>{selectedConnection.description}</p><Button presentation="insight-link" variant="ghost" onClick={openConnection}>{selectedConnection.action}<ChevronRight className="size-4" aria-hidden="true" /></Button></div><img src={`/images/family/${selectedConnection.image}`} alt="" loading="lazy" /></div>
    </section>
    <footer className="family-page-footer"><p>Keep what matters most in view.</p><Button onClick={onOpenReviews}>See progress reviews<ArrowRight className="size-4" aria-hidden="true" /></Button></footer>

    <div className="family-priority-help"><Disclosure><summary>How to use your priorities</summary><p className="mt-3 text-sm leading-7 text-text-secondary">Keep a goal in your family's own words and add a dated update when something changes. Choose View updates to see the goal's earlier updates.</p></Disclosure>{helpContent ? <Disclosure aria-label="Help and safety"><summary>Help and safety</summary>{helpContent}</Disclosure> : null}</div>

    {dialog?.type === "create" ? <Modal title="Set a goal" description="Start with something that would make a difference to your family." busy={busy} onClose={() => setDialog(null)}><GoalCreate patientId={patientId} embedded onBusyChange={setBusy} onDone={() => saved("Your goal has been added.")} /></Modal> : null}
    {dialog?.type === "update" && selectedGoal ? <Modal title={`Update ${selectedGoal.title}`} busy={busy} onClose={() => setDialog(null)}><GoalUpdate goal={selectedGoal} embedded onBusyChange={setBusy} onDone={() => saved("Your goal update has been saved.")} /></Modal> : null}
    {dialog?.type === "history" && selectedPriority ? <Modal title={`Updates for ${selectedPriority.goal.title}`} onClose={() => setDialog(null)}>
      <PriorityUpdates item={selectedPriority} />
      <ModalActions cancelLabel={null}><Button variant="ghost" onClick={() => setDialog({ type: "status", goalId: selectedPriority.goal.id })}>Change goal status</Button><Button variant="secondary" onClick={() => setDialog(null)}>Close</Button></ModalActions>
    </Modal> : null}
    {dialog?.type === "status" && selectedGoal ? <Modal title="Change goal status" busy={busy} onClose={() => setDialog(null)}><CareGoalStatusForm goal={selectedGoal} onBusyChange={setBusy} onSaved={() => saved("Your goal status has been updated.")} /></Modal> : null}
  </div>;
}

function PriorityRow({ item, onUpdate, onViewUpdates }: { item: FamilyPriority; onUpdate(): void; onViewUpdates(): void }) {
  const { goal, progress, updates, status } = item;
  const stage = status !== "active" ? status.charAt(0).toUpperCase() + status.slice(1) : updates.length ? "In progress" : "New";
  const owner = goal.ownerType === "family_defined" ? "Family defined" : "Clinician agreed";
  return <RecordRow className="family-priority-row" title={goal.title}
    leading={<>{status === "paused" ? <Pause aria-hidden="true" /> : <ClipboardList aria-hidden="true" />}<span className="sr-only">{stage}</span></>} leadingKind="icon"
    metadata={<>{owner} · {status === "paused" ? "Paused for now, with updates kept" : "A current goal for your family"}</>}
    actions={<><Button variant="ghost" aria-haspopup="dialog" onClick={onViewUpdates}>View updates</Button><Button variant="secondary" onClick={onUpdate}>Update goal</Button></>}>
    <LabelValueList columns={2} className="family-priority-overview-data"><LabelValue label="Why this matters to your family">{goal.description || "A goal your family can revisit as things change, with each update kept in context."}</LabelValue><LabelValue label="Latest update">{progress ? progress.primary : "No updates recorded yet"}</LabelValue></LabelValueList>
  </RecordRow>;
}

function PriorityUpdates({ item }: { item: FamilyPriority }) {
  const { goal, updates, status } = item;
  const stage = status !== "active" ? status.charAt(0).toUpperCase() + status.slice(1) : updates.length ? "In progress" : "New";
  return <>
    <div className="family-priority-facts"><LabelValueList columns={3}><LabelValue label="How we keep track">{goalTrackingLabel(goal)}</LabelValue><LabelValue label="Target date">{goal.targetDate ? displayDate(goal.targetDate) : "No date set"}</LabelValue><LabelValue label="Status">{stage}</LabelValue></LabelValueList></div>
    {updates.length ? <RecordTimeline label={`Updates for ${goal.title}`}>{updates.map((update) => {
      const display = displayGoalProgress(goal, update, goalUpdateAuthor(update.sourceKind));
      return <RecordTimelineEntry key={update.id} title={display.primary} date={update.observedOn} source={display.author} headingLevel={3}>{display.note && display.note !== display.primary ? <p>{display.note}</p> : null}</RecordTimelineEntry>;
    })}</RecordTimeline> : <p className="family-section-description">Add a dated update when there is something to record.</p>}
  </>;
}
