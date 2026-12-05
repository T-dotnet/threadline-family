import { flushSync } from "react-dom";
import { Modal } from "../ui/modal";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, CheckCircle2, CircleAlert, Clock3, Minus, Plus } from "lucide-react";
import { displayDate } from "../domain/longitudinal";
import { roleName } from "../domain/presentation";
import type { MeasurementRequest } from "../domain/model";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Disclosure } from "../ui/disclosure";
import { EmptyState, PageHeader } from "../ui/section";
import { RecordMetadata } from "../ui/record-timeline";
import { RecordRow } from "../ui/record-row";
import { EvidenceInfo } from "../ui/evidence-info";
import { MeasurementPanel } from "./MeasurementPanel";
import { OtherQuestionnaireRequests } from "./OtherQuestionnaireRequests";
import { CheckInEstimateBreakdown } from "./GoalD2Panels";
import { CheckInEffortDetails } from "./CheckInEffortDetails";
import { requestStatusLabel } from "../domain/collection";
import { familyQuestionnaireProgress } from "../domain/family-questionnaire-progress";
import { beforeAppNavigation } from "./app-navigation";
import { useDemo } from "./use-demo";
import { FamilyProgressBar, FamilyProgressRing as QuestionnaireProgressRing } from "../ui/family/progress";

const requestKindLabels: Record<MeasurementRequest["requestKind"], string> = { plan: "Scheduled", ad_hoc: "One-off", review: "Review", family_initiated: "Family initiated" };

export function FamilyQuestionnairesView({ patientId, requestId, section, onOpenRequest, onShowAll, helpContent }: { patientId: string; requestId?: string; section?: "requests" | "history"; onSectionChange?(section: "requests" | "history"): void; onOpenRequest(requestId: string): void; onShowAll(): void; helpContent?: ReactNode }) {
  const { state, user } = useDemo();
  const [detailsRequestId, setDetailsRequestId] = useState<string | null>(null);
  const [questionnaireBusy, setQuestionnaireBusy] = useState(false);
  const [questionnaireEditing, setQuestionnaireEditing] = useState(false);
  const [observationDateDirty, setObservationDateDirty] = useState(false);
  const [unsavedResponse, setUnsavedResponse] = useState(false);
  const acknowledgedClose = useRef(false);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const protection = useRef({ busy: false, editing: false, observationDateDirty: false, unsavedResponse: false });
  protection.current = { busy: questionnaireBusy, editing: questionnaireEditing, observationDateDirty, unsavedResponse };
  function mayLeaveQuestionnaire() {
    if (!protection.current.editing) return true;
    if (protection.current.unsavedResponse) return window.confirm("Your latest answer has not been saved. Leave this questionnaire and discard that answer?");
    return !protection.current.observationDateDirty || window.confirm("Discard your unsaved observation date and leave this questionnaire?");
  }
  useEffect(() => {
    const navigating = (event: Event) => { if (!acknowledgedClose.current && (protection.current.busy || !mayLeaveQuestionnaire())) event.preventDefault(); };
    const leaving = (event: BeforeUnloadEvent) => { if (protection.current.busy || (protection.current.editing && (protection.current.observationDateDirty || protection.current.unsavedResponse))) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener(beforeAppNavigation, navigating);
    window.addEventListener("beforeunload", leaving);
    return () => { window.removeEventListener(beforeAppNavigation, navigating); window.removeEventListener("beforeunload", leaving); };
  }, []);
  const navigationId = useId();
  const previousRequests = state.measurementRequests.filter((item) => item.patientId === patientId && item.respondent !== "teacher" && ["completed", "cancelled", "expired"].includes(item.status))
    .sort((left, right) => (right.completedAt ?? right.dueDate ?? "").localeCompare(left.completedAt ?? left.dueDate ?? "") || left.id.localeCompare(right.id));
  const preparation = familyQuestionnaireProgress(state, patientId, user?.id);
  function ownDraft(id: string) { const request = state.measurementRequests.find((item) => item.id === id && item.patientId === patientId); return request ? preparation.request(request).draft : undefined; }
  const requests = [...preparation.open].sort((a, b) => Number(Boolean(ownDraft(b.id)?.responses.length)) - Number(Boolean(ownDraft(a.id)?.responses.length)) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.id.localeCompare(b.id));
  const otherRequests = state.measurementRequests.filter((item) => item.patientId === patientId && (item.respondent === "child" || item.respondent === "clinician") && ["issued", "pending", "in_progress", "overdue"].includes(item.status))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.id.localeCompare(b.id));
  function closeAcknowledgedQuestionnaire(reason?: "close" | "submitted") {
    if (reason !== "submitted" && (protection.current.busy || !mayLeaveQuestionnaire())) return false;
    if (reason === "submitted") {
      protection.current.observationDateDirty = false;
      setObservationDateDirty(false);
      // The acknowledged submission must release the modal's save lock before routing.
      flushSync(() => setQuestionnaireBusy(false));
    }
    acknowledgedClose.current = true;
    try { onShowAll(); } finally { acknowledgedClose.current = false; }
  }
  const selectedRequest = state.measurementRequests.find((item) => item.id === requestId && item.patientId === patientId && item.respondent === "parent");
  const childName = state.patients.find((item) => item.id === patientId)?.givenName;

  return <section aria-label="Family questionnaires" className="family-questionnaires">
    {requestId ? <Modal key={requestId} title={selectedRequest?.displayName ?? "Your questionnaire"} context={[childName, selectedRequest?.dueDate ? `Due ${displayDate(selectedRequest.dueDate)}` : undefined].filter(Boolean).join(" · ")} closeLabel="Close questionnaire" busy={questionnaireBusy} dirty={false} returnFocusRef={returnFocus} onClose={() => { closeAcknowledgedQuestionnaire("close"); }} onNavigateAway={() => undefined}>
      <section aria-label="Your questionnaire" className="family-questionnaire-entry family-questionnaire-modal" aria-busy={questionnaireBusy || undefined}>
        <MeasurementPanel key={requestId} patientId={patientId} requestId={requestId} sections="requests" autoStart onCloseQuestionnaire={closeAcknowledgedQuestionnaire} onBusyChange={setQuestionnaireBusy} onEditingChange={setQuestionnaireEditing} onObservationDateChange={setObservationDateDirty} onUnsavedResponseChange={setUnsavedResponse} />
      </section>
    </Modal> : null}
    <div className="family-questionnaire-intro"><PageHeader level={2} title="Your questionnaires" description={requests.length ? `${requests.length} ${requests.length === 1 ? "questionnaire" : "questionnaires"} to complete. You can save your answers and come back.` : "Questionnaires shared with you will appear here."} /></div>
    {preparation.total ? <section className="family-questionnaire-preparation" aria-labelledby={`${navigationId}-progress`}>
      <header><h3 id={`${navigationId}-progress`}>Preparation progress</h3><span className="family-questionnaire-preparation-percent">{preparation.percent}% done</span>{requests.length ? <Button presentation="questionnaire-start" aria-label={`${ownDraft(requests[0].id)?.responses.length ? "Continue" : "Start"} next questionnaire: ${requests[0].displayName}${requests[0].dueDate ? `, due ${displayDate(requests[0].dueDate)}` : ""}`} onClick={() => onOpenRequest(requests[0].id)}>{ownDraft(requests[0].id)?.responses.length ? "Continue next" : "Start next"}<ArrowRight className="size-4" aria-hidden="true" /></Button> : null}</header>
      <FamilyProgressBar presentation="preparation" className="family-questionnaire-preparation-bar" label="Family questionnaires completed" valueText={`${preparation.completed} of ${preparation.total} questionnaires completed`} value={preparation.completed} max={preparation.total} />
      <p className="family-questionnaire-preparation-description">{preparation.completed} of {preparation.total} questionnaires completed. Answers save as you go. You can return later.</p>
    </section> : null}
    <div>
    {requests.length + previousRequests.length ? <ul aria-label="Your questionnaires" className="family-questionnaire-checklist">{[...requests, ...previousRequests].map((request, index) => {
      const closed = ["completed", "cancelled", "expired"].includes(request.status);
      if (closed) {
        const resultIds = state.measurementResults.filter((result) => result.patientId === patientId && state.measurementSessions.some((session) => session.id === result.sessionId && session.patientId === patientId && session.requestId === request.id)).map((result) => result.id);
        const expanded = detailsRequestId === request.id;
        return <li key={request.id} className="family-questionnaire-row">
          <div className="family-questionnaire-accordion">
            <RecordRow as="div" title={request.displayName}
              leading={<QuestionnaireProgressRing presentation="questionnaire" className="family-questionnaire-ring" percent={request.status === "completed" ? 100 : 0} label={requestStatusLabel(request.status)} />}
              badge={<span className="family-questionnaire-row-status"><Badge tone={request.status === "completed" ? "success" : "neutral"}>{request.status === "completed" ? <Check aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}{requestStatusLabel(request.status)}</Badge></span>}
              metadata={<><span>{requestKindLabels[request.requestKind]} request</span><span aria-hidden="true">·</span><span>{roleName(request.respondent)}</span>{request.completedAt ? <><span aria-hidden="true">·</span><time dateTime={request.completedAt}>Completed {displayDate(request.completedAt)}</time></> : null}{request.dueDate ? <time dateTime={request.dueDate}>Requested for {displayDate(request.dueDate)}</time> : <span>{request.dueLabel || "No due date recorded"}</span>}</>}
              actions={<Button variant="secondary" aria-label={`${expanded ? "Close" : "Open"} details: ${request.displayName}${request.completedAt ? `, completed ${displayDate(request.completedAt)}` : ""}`} aria-expanded={expanded} aria-controls={`${navigationId}-${request.id}-details`} onClick={() => setDetailsRequestId(expanded ? null : request.id)}>{expanded ? "Close details" : "Open details"}<ArrowRight className="size-4" aria-hidden="true" /></Button>}
              details={expanded ? <section id={`${navigationId}-${request.id}-details`} aria-label={`Details: ${request.displayName}`} className="space-y-5"><RecordMetadata><span>Instrument version {request.instrumentVersion}</span></RecordMetadata>{request.issuedAt ? <RecordMetadata><time dateTime={request.issuedAt}>Shared {displayDate(request.issuedAt)}</time></RecordMetadata> : null}{resultIds.length ? resultIds.map((resultId) => <MeasurementPanel key={resultId} patientId={patientId} showPlan={false} sections="history" resultId={resultId} />) : <p>{request.status === "completed" ? "No saved result is available for this questionnaire." : "This request was closed without a completed result."}</p>}</section> : null}
            />
          </div>
        </li>;
      }
      const progress = preparation.request(request);
      const started = Boolean(progress.draft?.responses.length);
      const status = request.status === "overdue" ? "Overdue" : started ? "In progress" : "Not started";
      const action = started ? "Continue" : "Start";
      return <li key={request.id} className="family-questionnaire-row">
        <Disclosure className="family-questionnaire-accordion" open={index === 0}>
          <summary className="family-questionnaire-row-main">
            <RecordRow as="div" title={request.displayName} actionsPlacement="inline"
              leading={<QuestionnaireProgressRing presentation="questionnaire" className="family-questionnaire-ring" percent={progress.percent} label={progress.total ? `${progress.answered} of ${progress.total} questions answered` : "Question count is not available"} />}
              badge={<span className="family-questionnaire-row-status"><Badge tone={request.status === "overdue" ? "warning" : "neutral"}>{started ? <Clock3 aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}{status}</Badge></span>}
              metadata={<><span>{requestKindLabels[request.requestKind]} request</span><span aria-hidden="true">·</span>{request.dueDate ? <time dateTime={request.dueDate}>Due {displayDate(request.dueDate)}</time> : <span>{request.dueLabel || "No due date recorded"}</span>}{progress.total ? <><span aria-hidden="true">·</span><span>{progress.answered} of {progress.total} questions answered</span></> : null}</>}
              actions={<span className="family-questionnaire-row-toggle" aria-hidden="true"><Plus /><Minus /></span>} />
          </summary>
          <div className="family-questionnaire-row-detail">
            <p>Your answers stay with this questionnaire, separately from other people's contributions.</p>
            {started ? <p className="family-questionnaire-saved">{progress.draft!.responses.length} {progress.draft!.responses.length === 1 ? "response" : "responses"} saved.</p> : null}
            <Button ref={request.id === requestId ? returnFocus : undefined} variant="secondary" presentation="questionnaire" className="family-questionnaire-row-action" aria-label={`${action} ${request.displayName}${request.dueDate ? `, due ${displayDate(request.dueDate)}` : ""}`} onClick={() => onOpenRequest(request.id)}>{action} questionnaire<ArrowRight className="size-4" aria-hidden="true" /></Button>
          </div>
        </Disclosure>
      </li>;
    })}</ul> : <EmptyState icon={CheckCircle2} title="You're up to date" description="You have no questionnaires to complete. New requests from your care team will appear here." />}
        <OtherQuestionnaireRequests requests={otherRequests} />
    </div>
    <Disclosure className="mt-8" open={section === "history"}><summary>Questionnaire information and help</summary><div className="mt-5 space-y-8"><CheckInEffortDetails patientId={patientId} showSummary embedded showBreakdown={false} /><section aria-label="Results and recorded answers"><h3 className="mb-4 text-base font-semibold text-heading">Results and recorded answers</h3><MeasurementPanel patientId={patientId} showPlan={false} sections="history" /></section>
    <section aria-label="About these questionnaires"><h3 className="text-base font-semibold text-heading">About these questionnaires</h3><div className="mt-4 max-w-prose space-y-4 text-sm leading-6 text-text-secondary"><p>Your answers are kept with the questionnaire they belong to, separately from other people's contributions.</p>{requests.some((item) => item.instrumentKey === "swan") ? <p>SWAN remains an interim instrument with its own identity and scoring. It is not SNAP-5 and the two are never combined.</p> : null}<EvidenceInfo label="Why these measures matter" explanationKeys={["uc-04-adhd-symptom-scores", "uc-05-parent-and-teacher-comparisons", "uc-06-functional-impairment-scores", "uc-07-emotional-wellbeing-scores", "uc-14-clinical-global-impression"]} /></div></section>
    {helpContent ? <section aria-label="Help and safety"><h3 className="text-base font-semibold text-heading">Help and safety</h3>{helpContent}</section> : null}
    </div></Disclosure>
    <CheckInEstimateBreakdown patientId={patientId} embedded className="mt-0" />
  </section>;
}
