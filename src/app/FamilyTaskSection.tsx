import { ArrowRight, Check, ClipboardList, ListTodo } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { familyQuestionnaireProgress } from "../domain/family-questionnaire-progress";
import { displayDate } from "../domain/longitudinal";
import { familyVisibleRequests } from "../domain/story";
import { Button } from "../ui/button";
import { RecordRow } from "../ui/record-row";
import { HistoryModalRow } from "../ui/history-modal-row";
import { FamilySectionLabel } from "../ui/family/surface";
import { EmptyState, SectionHeading } from "../ui/section";
import { useDemo } from "./use-demo";
import "../family-tasks.css";

type FamilyTask = {
  id: string;
  sourceId: string;
  kind: "action" | "questionnaire";
  title: string;
  detail: string;
  dueDate: string | null;
  dueLabel: string;
  completed: boolean;
  completedAt: string | null;
  started: boolean;
};

export function FamilyTaskSection({ patientId, onOpenQuestionnaire }: { patientId: string; onOpenQuestionnaire(requestId: string): void }) {
  const demo = useDemo() as ReturnType<typeof useDemo> & { reopenFamilyTask?(actionId: string): Promise<void> };
  const { state, user } = demo;
  const titleId = useId();
  const [taskPage, setTaskPage] = useState({ patientId, index: 0 });
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const pending = useRef<symbol | null>(null);
  const currentPatient = useRef(patientId);
  currentPatient.current = patientId;
  useEffect(() => { pending.current = null; setBusy(null); setNotice(""); setError(""); }, [patientId]);

  const preparation = familyQuestionnaireProgress(state, patientId, user?.id);
  const openRequestIds = new Set(familyVisibleRequests(state.measurementRequests, patientId).map((request) => request.id));
  const tasks: FamilyTask[] = [
    ...state.actions.filter((action) => action.patientId === patientId && action.audience === "family" && ["open", "complete"].includes(action.status)).map((action) => {
      const metadata = action as typeof action & { dueDate?: string | null; completedAt?: string | null };
      return { id: `action:${action.id}`, sourceId: action.id, kind: "action" as const, title: action.title, detail: action.detail, dueDate: metadata.dueDate ?? null, dueLabel: action.dueLabel, completed: action.status === "complete", completedAt: metadata.completedAt ?? null, started: false };
    }),
    ...state.measurementRequests.filter((request) => request.patientId === patientId && request.respondent === "parent" && (openRequestIds.has(request.id) || request.status === "completed")).map((request) => ({
      id: `questionnaire:${request.id}`, sourceId: request.id, kind: "questionnaire" as const, title: request.displayName, detail: "Complete the questionnaire your clinician has assigned to your family.", dueDate: request.dueDate, dueLabel: request.dueLabel, completed: request.status === "completed", completedAt: request.completedAt, started: Boolean(preparation.request(request).draft?.responses.length),
    })),
  ];
  const open = tasks.filter((task) => !task.completed).sort((left, right) => (left.dueDate ?? "9999").localeCompare(right.dueDate ?? "9999"));
  const completed = tasks.filter((task) => task.completed).sort((left, right) => (right.completedAt ?? "").localeCompare(left.completedAt ?? ""));
  const pageSize = 5;
  const lastPage = Math.max(0, Math.ceil(open.length / pageSize) - 1);
  const currentPage = taskPage.patientId === patientId ? Math.min(taskPage.index, lastPage) : 0;
  const pageStart = currentPage * pageSize;
  const visibleTasks = open.slice(pageStart, pageStart + pageSize);
  useEffect(() => {
    setTaskPage(previous => previous.patientId === patientId && previous.index <= lastPage ? previous : { patientId, index: previous.patientId === patientId ? lastPage : 0 });
  }, [patientId, lastPage]);


  async function changeStatus(task: FamilyTask) {
    if (pending.current || task.kind !== "action" || (task.completed && !demo.reopenFamilyTask)) return;
    const operation = Symbol(task.id);
    pending.current = operation;
    setBusy(task.id); setError(""); setNotice("");
    try {
      if (task.completed) await demo.reopenFamilyTask!(task.sourceId);
      else await demo.completeAction(task.sourceId);
      if (pending.current === operation && currentPatient.current === patientId) setNotice(task.completed ? "Task moved back to your to-do list." : "Task marked as done.");
    } catch (cause) {
      if (pending.current === operation && currentPatient.current === patientId) setError(cause instanceof Error ? cause.message : "The task could not be updated. Please try again.");
    } finally {
      if (pending.current === operation) { pending.current = null; setBusy(null); }
    }
  }

  function row(task: FamilyTask) {
    const questionnaire = task.kind === "questionnaire";
    return <RecordRow className={`family-practical-task${task.completed ? " family-practical-task-complete" : ""}`} key={task.id} title={task.title}
      leading={task.completed ? <Check aria-hidden="true" /> : questionnaire ? <ClipboardList aria-hidden="true" /> : <ListTodo aria-hidden="true" />} leadingKind="icon"
      metadata={<>{questionnaire ? "Questionnaire" : "From your clinician"}{task.completed ? <>{" · Completed"}{task.completedAt ? <> <time dateTime={task.completedAt}>{displayDate(task.completedAt)}</time></> : null}</> : task.dueDate ? <> · <time dateTime={task.dueDate}>Due {displayDate(task.dueDate)}</time></> : task.dueLabel ? ` · ${task.dueLabel}` : ""}</>}
      description={!task.completed && task.detail ? task.detail : undefined}
      actions={questionnaire ? !task.completed ? <Button variant="secondary" onClick={() => onOpenQuestionnaire(task.sourceId)} aria-label={`${task.started ? "Continue questionnaire" : "Open questionnaire"}: ${task.title}`}>{task.started ? "Continue questionnaire" : "Open questionnaire"}<ArrowRight className="size-4" aria-hidden="true" /></Button> : null
          : !task.completed || demo.reopenFamilyTask ? <Button variant={task.completed ? "ghost" : "secondary"} disabled={Boolean(busy)} isLoading={busy === task.id} onClick={() => void changeStatus(task)} aria-label={`${task.completed ? "Mark as not done" : "Mark done"}: ${task.title}`}>{!task.completed && busy !== task.id ? <Check className="size-4" aria-hidden="true" /> : null}{task.completed ? "Mark as not done" : "Mark done"}</Button> : null}
    />;
  }

  return <section className="family-task-section" aria-labelledby={titleId}>
    <header className="family-task-section-heading"><FamilySectionLabel>Your tasks</FamilySectionLabel><SectionHeading presentation="tasks" id={titleId}>Practical things to do.</SectionHeading></header>
    <p className="family-task-section-intro">Questionnaires and other tasks your clinician has assigned to your family.</p>
    {notice ? <p role="status" className="family-task-notice">{notice}</p> : null}
    {error ? <p role="alert" className="family-task-error">{error}</p> : null}
    {open.length ? <div className="family-practical-task-list" role="list" aria-label="Tasks to do">{visibleTasks.map((task) => <div role="listitem" key={task.id}>{row(task)}</div>)}</div> : <EmptyState compact title="You are up to date" description="There are no outstanding tasks. New tasks from your care team will appear here." />}
    {open.length > pageSize ? <nav aria-label="Task pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-text-secondary" aria-live="polite">{pageStart + 1}–{Math.min(pageStart + pageSize, open.length)} of {open.length} tasks</p>
      <div className="flex gap-2"><Button variant="ghost" aria-label="Previous tasks" disabled={currentPage === 0 || Boolean(busy)} onClick={() => setTaskPage({ patientId, index: currentPage - 1 })}>Previous</Button><Button variant="secondary" aria-label="Next tasks" disabled={currentPage === lastPage || Boolean(busy)} onClick={() => setTaskPage({ patientId, index: currentPage + 1 })}>Next</Button></div>
    </nav> : null}
    {completed.length ? <HistoryModalRow key={patientId} label={`Completed tasks (${completed.length})`} busy={Boolean(busy)} className="border-t border-divider"><div className="family-practical-task-list" role="list" aria-label="Completed tasks">{completed.map((task) => <div role="listitem" key={task.id}>{row(task)}</div>)}</div></HistoryModalRow> : null}
  </section>;
}
