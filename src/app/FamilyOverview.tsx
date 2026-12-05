import { ArrowRight, CheckCircle2, ChevronRight, MessageSquarePlus, Target } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { familyQuestionnaireProgress } from "../domain/family-questionnaire-progress";
import { familyPriorities } from "../domain/family-priorities";
import { familyUnderstanding } from "../domain/family-understanding";
import { displayDate } from "../domain/longitudinal";
import { familyVisibleActions, familyVisibleRequests } from "../domain/story";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, SectionHeading } from "../ui/section";
import { RecordRow } from "../ui/record-row";
import { useDemo } from "./use-demo";
import { FamilySectionLabel, FamilySurface } from "../ui/family/surface";
import { FamilyContextPanel } from "../ui/family/context-panel";
import { FamilyReviewSchedule } from "./FamilySectionPictures";
import { FamilyNotePrompt } from "./FamilyNotePrompt";
import { FamilyHomeGoalsDialog } from "./FamilyHomeGoalsDialog";
import "../family-overview.css";

export type FamilyOverviewProps = {
  patientId: string;
  noteOpen?: boolean;
  onAddNote(): void;
  onOpenQuestionnaire(requestId: string): void;
  onOpenQuestionnaires(): void;
  onOpenUnderstanding(): void;
  onOpenSummary(): void;
  onOpenReviews(): void;
  onOpenMessages(): void;
  onOpenPriorities(): void;
};

export function FamilyOverview({ patientId, noteOpen = false, onAddNote, onOpenQuestionnaire, onOpenQuestionnaires, onOpenUnderstanding, onOpenSummary, onOpenReviews }: FamilyOverviewProps) {
  const { state, user } = useDemo();
  const goalAction = useRef<HTMLButtonElement>(null);
  const [goalDialog, setGoalDialog] = useState<{ ownerId: string; patientId: string; intent: "create" | "update"; initialGoalId?: string } | null>(null);
  const [goalNotice, setGoalNotice] = useState<{ ownerId: string; patientId: string; text: string } | null>(null);
  useEffect(() => {
    setGoalDialog(null);
    setGoalNotice(null);
  }, [user?.id, patientId]);
  const patient = state.patients.find((item) => item.id === patientId);
  if (!user || !patient) return null;
  const ownerId = user.id;

  const preparation = familyQuestionnaireProgress(state, patientId, user.id);
  const hasDraft = (request: typeof state.measurementRequests[number]) => Boolean(preparation.request(request).draft?.responses.length);
  const requests = familyVisibleRequests(state.measurementRequests, patientId).sort((left, right) =>
    Number(hasDraft(right)) - Number(hasDraft(left)) || (left.dueDate ?? "9999").localeCompare(right.dueDate ?? "9999") || left.id.localeCompare(right.id));
  const currentGoals = familyPriorities(state, patientId).current;
  const goal = currentGoals[0]?.goal;
  const scopedGoalDialog = goalDialog?.ownerId === user.id && goalDialog.patientId === patientId ? goalDialog : null;
  const scopedGoalNotice = goalNotice?.ownerId === user.id && goalNotice.patientId === patientId ? goalNotice.text : null;
  function openGoals() {
    setGoalNotice(null);
    setGoalDialog({ ownerId, patientId, intent: goal ? "update" : "create", ...(currentGoals.length === 1 && goal ? { initialGoalId: goal.id } : {}) });
  }
  const actions = familyVisibleActions(state.actions, patientId);
  const taskCount = requests.length + actions.length;
  const tasks = [
    ...requests.map((request) => ({ kind: "questionnaire" as const, request })),
    ...actions.map((action) => ({ kind: "action" as const, action })),
  ];
  const taskGroups = [
    { label: "Now", tasks: tasks.slice(0, 1) },
    { label: "Next", tasks: tasks.slice(1, 2) },
    { label: "Later", tasks: tasks.slice(2, 3) },
  ];
  const picture = familyUnderstanding(state, patientId);
  const sharedReport = picture.report;
  const synthesis = taskCount
    ? `You have ${taskCount} ${taskCount === 1 ? "thing" : "things"} to do for ${patient.givenName}. Pick up where you left off, and keep new observations together in Your story.`
    : `There are no questionnaires or tasks to complete for ${patient.givenName} right now. Keep everyday observations and things going well in Your story, at your own pace.`;

  return <div className="family-overview">
    <div className="family-overview-hero family-context-pair">
      <FamilyContextPanel label="Key synthesis" className="family-overview-synthesis" action={<Button variant="secondary" onClick={sharedReport ? onOpenSummary : onOpenUnderstanding}>{sharedReport ? "Read shared summary" : "View your story"}<ArrowRight className="size-4" aria-hidden="true" /></Button>}>
        {synthesis}
      </FamilyContextPanel>
      <FamilyReviewSchedule patientId={patientId} onOpenReviews={onOpenReviews} />
    </div>
    <div className="family-overview-main">
      <section className="family-overview-today" aria-labelledby="family-overview-today-title">
        <header className="family-overview-section-header">
          <div><SectionHeading presentation="overview" id="family-overview-today-title">To do</SectionHeading><p>{taskCount ? `${taskCount} ${taskCount === 1 ? "thing" : "things"} to do for ${patient.givenName}.` : "You can add an update whenever something changes."}</p></div>
          <Button presentation="compact" variant="ghost" onClick={onOpenQuestionnaires}>All questionnaires<ChevronRight className="size-4" aria-hidden="true" /></Button>
        </header>
        {taskCount ? <div className="family-overview-task-groups">
          {taskGroups.filter((group) => group.tasks.length).map((group) => <section key={group.label} className="family-overview-task-group" aria-labelledby={`family-overview-task-${group.label.toLowerCase()}`}>
            <h3 id={`family-overview-task-${group.label.toLowerCase()}`} className="family-overview-task-period">{group.label}</h3>
            <ul aria-label={`${group.label} tasks`} className="family-overview-task-list">
              {group.tasks.map((task) => {
                if (task.kind === "action") return <li key={task.action.id} className="family-overview-task">
                  <RecordRow as="div" density="compact" headingLevel={4} title={task.action.title} metadata={task.action.dueLabel || undefined} description={task.action.detail} actions={<Button variant="ghost" onClick={onOpenUnderstanding}>View your story<ChevronRight className="size-4" aria-hidden="true" /></Button>} />
                </li>;
                const { request } = task;
                const draft = hasDraft(request);
                return <li key={request.id} className="family-overview-task">
                  <RecordRow as="div" density="compact" headingLevel={4} title={request.displayName} badge={draft ? <Badge tone="info">In progress</Badge> : request.status === "overdue" ? <Badge tone="warning">Overdue</Badge> : undefined}
                    metadata={<><span>Questionnaire</span><span aria-hidden="true">·</span>{request.dueDate ? <time dateTime={request.dueDate}>Due {displayDate(request.dueDate)}</time> : <span>{request.dueLabel}</span>}</>}
                    description={draft ? "Pick up from your saved answers." : undefined}
                    actions={<Button variant={group.label === "Now" ? "brand" : "secondary"} aria-label={`${draft ? "Continue" : "Open"} ${request.displayName}`} onClick={() => onOpenQuestionnaire(request.id)}>{draft ? "Continue" : "Open questionnaire"}</Button>} />
                </li>;
              })}
            </ul>
          </section>)}
        </div> : <EmptyState compact icon={CheckCircle2} title="Nothing needs your attention today" description="New questionnaires and tasks will appear here. You can still record something you noticed or something going well." action={!noteOpen ? <Button onClick={onAddNote}><MessageSquarePlus className="size-4" aria-hidden="true" />Add an update</Button> : undefined} />}
      </section>
    </div>

    <section className="family-home-ready" aria-labelledby="family-home-ready-title">
      <header className="family-home-ready-heading"><FamilySectionLabel>What needs your attention</FamilySectionLabel><SectionHeading presentation="ready" id="family-home-ready-title">Ready when you are.</SectionHeading></header>
    {scopedGoalNotice ? <p role="status" className="family-home-goal-notice">{scopedGoalNotice}</p> : null}
    <div className="family-home-cards">
      <FamilySurface as="article" tone="mint" padding="inherit" className="family-home-card" aria-labelledby="family-home-priorities-title">
        <Target className="family-home-card-icon" aria-hidden="true" />
        <h3 id="family-home-priorities-title">Your goals</h3>
        <p className="family-home-card-description">Goals that matter to your family, kept in focus.</p>
        <div className="family-home-card-record">
          <RecordRow as="div" density="flush" headingLevel={4} title={goal ? goal.title : "Start with what matters to your family"} metadata={goal ? goal.ownerType === "family_defined" ? "Family defined" : "Clinician agreed" : "Your everyday goals can begin here."} />
        </div>
        <Button ref={goalAction} variant="white" onClick={openGoals}>{!goal ? "Set a goal" : currentGoals.length === 1 ? "Update goal" : "Update goals"}<ArrowRight aria-hidden="true" /></Button>
      </FamilySurface>
      <FamilyNotePrompt headingLevel={3} childName={patient.givenName} onAddNote={onAddNote} />
    </div>
    </section>
    {scopedGoalDialog ? <FamilyHomeGoalsDialog key={`${user.id}:${patientId}`} patientId={patientId} intent={scopedGoalDialog.intent} initialGoalId={scopedGoalDialog.initialGoalId} returnFocusRef={goalAction} onClose={() => setGoalDialog(null)} onSaved={(text) => { setGoalNotice({ ownerId: user.id, patientId, text }); setGoalDialog(null); }} /> : null}
  </div>;
}
