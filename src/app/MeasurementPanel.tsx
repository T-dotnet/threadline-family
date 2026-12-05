import { LabelValue, LabelValueList } from "../ui/label-value";
import { Disclosure } from "../ui/disclosure";
import { ChevronRight, ClipboardList, Clock3, FileCheck2, History, LockKeyhole, Save, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { InstrumentDefinition, MeasurementResponse, ResponseState, ResponseValue } from "../domain/instrument";
import type { MeasurementRequest, MeasurementSession } from "../domain/model";
import { isOpenRequest, requestStatusLabel } from "../domain/collection";
import { displayDate } from "../domain/longitudinal";
import { localCalendarDate } from "../domain/calendar-date";
import { FamilyProgressBar } from "../ui/family/progress";
import { Badge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { EmptyState, Section, SectionContent, SectionHeader, SectionHeading } from "../ui/section";
import { Input, Select } from "../ui/input";
import { ModalActions } from "../ui/modal";
import { EvidenceInfo } from "../ui/evidence-info";
import { RecordTimeline, RecordTimelineEntry } from "../ui/record-timeline";
import { useDemo } from "./use-demo";
import { QuestionItemRenderer } from "./QuestionItemRenderer";
import { MeasurementPlanPanel } from "./MeasurementPlanPanel";
import { MeasurementBaselineActions } from "./MeasurementBaselineActions";
import { QuestionnaireRequestControls } from "./QuestionnaireRequestControls";
import { ConsolidatedMeasurementTrajectories } from "./ConsolidatedMeasurements";
import { CheckInBurdenPanel } from "./GoalD2Panels";
import { NavigatorEvidenceImport } from "./NavigatorEvidenceImport";
import { EvidenceImportActions } from "./EvidenceImportActions";
import { EvidencePackageHistory } from "./EvidencePackageHistory";
import { RequestMeasureAction } from "./RequestMeasureAction";
import { OriginalMeasurementSubmission } from "./OriginalMeasurementSubmission";

const navigatorImportEnabled = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_NAVIGATOR_IMPORT_ENABLED === "true";
const requestKindLabels: Record<MeasurementRequest["requestKind"], string> = { plan: "Scheduled", ad_hoc: "One-off", review: "Review", family_initiated: "Family initiated" };
const respondentLabels: Record<MeasurementRequest["respondent"], string> = { parent: "Parent", teacher: "Teacher", clinician: "Clinician", child: "Child" };

export function MeasurementPanel({ patientId, showPlan = true, sections = "all", presentation = "history", resultId, importId, domainKey, requestId, autoStart = false, onCloseQuestionnaire, onBusyChange, onEditingChange, onObservationDateChange, onUnsavedResponseChange }: { patientId: string; showPlan?: boolean; sections?: "all" | "requests" | "history"; presentation?: "history" | "submission"; resultId?: string; importId?: string; domainKey?: string; requestId?: string; autoStart?: boolean; onCloseQuestionnaire?(reason?: "close" | "submitted"): boolean | void; onBusyChange?(busy: boolean): void; onEditingChange?(editing: boolean): void; onObservationDateChange?(dirty: boolean): void; onUnsavedResponseChange?(dirty: boolean): void }) {
  const demo = useDemo();
  const { state, user } = demo;
  const familyOverview = user?.role === "family" && sections === "all";
  const HistoryContainer = familyOverview ? Disclosure : "div";
  const HistoryHeading = sections === "all" ? "h2" : "h4";
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const request = state.measurementRequests.find((item) => item.id === requestId && item.patientId === patientId && item.respondent === "parent" && isOpenRequest(item));
    return user?.role === "family" && request ? state.measurementSessions.find((item) => item.patientId === patientId && item.requestId === request.id && item.contributorId === user.id && ["draft", "in_progress"].includes(item.status))?.id ?? null : null;
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [showAllRequests, setShowAllRequests] = useState(false);
  const [starting, setStarting] = useState(false);
  const attemptedRequest = useRef<string | null>(null);
  const [pendingRequests, setPendingRequests] = useState<Record<string, boolean>>({});
  const hasPendingRequest = Object.values(pendingRequests).some(Boolean);
  const [pendingBaselines, setPendingBaselines] = useState<Record<string, boolean>>({});
  const hasPendingBaseline = Object.values(pendingBaselines).some(Boolean);
  const [normContext, setNormContext] = useState<Record<string, { gradeBand: string; normGender: string }>>({});
  const requests = state.measurementRequests.filter((request) => request.patientId === patientId && (!requestId || request.id === requestId) && (user?.role !== "family" || request.respondent === "parent"));
  const sessions = state.measurementSessions.filter((session) => session.patientId === patientId);
  const results = state.measurementResults.filter((result) => result.patientId === patientId && !importId && (!resultId || result.id === resultId));
  const imports = state.measurementImports.filter((item) => item.patientId === patientId && !resultId && (!importId || item.importId === importId));
  const evidence = state.evidenceImports.filter((item) => item.patientId === patientId);
  const baselines = state.measurementBaselines.filter((item) => item.patientId === patientId);
  const activeSession = sessions.find(({ id }) => id === activeSessionId);
  useEffect(() => { onBusyChange?.(hasPendingRequest || hasPendingBaseline || starting); return () => onBusyChange?.(false); }, [hasPendingRequest, hasPendingBaseline, starting, onBusyChange]);
  useEffect(() => { onEditingChange?.(Boolean(activeSession)); return () => onEditingChange?.(false); }, [activeSession?.id, onEditingChange]);
  const orderedRequests = sections === "requests" ? [...requests].sort((a, b) => Number(isOpenRequest(b) && b.status !== "draft") - Number(isOpenRequest(a) && a.status !== "draft") || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.id.localeCompare(b.id)) : requests;
  function resumableSession(request: MeasurementRequest) {
    return isOpenRequest(request) && request.status !== "draft" ? sessions.find((session) => session.requestId === request.id && session.contributorId === user?.id && ["draft", "in_progress"].includes(session.status)) : undefined;
  }
  const visibleRequests = sections === "requests" || showAllRequests ? orderedRequests : orderedRequests.slice(0, 6);
  const RequestContainer = sections === "requests" ? "section" : Section;
  const RequestContent = sections === "requests" ? "div" : SectionContent;
  const hasSwan = requests.some((request) => request.instrumentKey === "swan") || results.some((result) => result.instrumentKey === "swan");
  const hasRcads = requests.some((request) => request.instrumentKey.startsWith("rcads-25")) || results.some((result) => result.instrumentKey.startsWith("rcads-25"));

  async function start(requestId: string, informant: string) {
    try {
      setStarting(true);
      setNotice(null);
      const request = requests.find(({ id }) => id === requestId);
      const definition = state.instrumentDefinitions.find(({ id }) => id === request?.instrumentDefinitionId)?.definition;
      const selectedNorm = normContext[requestId];
      if (definition?.scoring.method === "rcads25_raw_tscore" && (!selectedNorm?.gradeBand || !selectedNorm?.normGender)) throw new Error("Confirm the RCADS-25 grade band and norm reference group before starting.");
      const id = await demo.startMeasurementSession(patientId, requestId, informant, definition?.scoring.method === "rcads25_raw_tscore" ? { rcads25Norm: selectedNorm } : {});
      setActiveSessionId(id);
    } catch (error) { setNotice(message(error)); }
    finally { setStarting(false); }
  }

  useEffect(() => {
    const request = requests.find((item) => item.id === requestId && isOpenRequest(item) && item.status !== "draft");
    const definition = state.instrumentDefinitions.find((item) => item.id === request?.instrumentDefinitionId)?.definition;
    if (autoStart && user?.role === "family" && request && !activeSessionId && attemptedRequest.current !== request.id && definition?.scoring.method !== "rcads25_raw_tscore") {
      attemptedRequest.current = request.id;
      void start(request.id, request.respondent);
    }
  }, [autoStart, requestId, activeSessionId, user?.id]);

  if (requestId && !requests.length) return <EmptyState icon={LockKeyhole} title="This questionnaire is unavailable" description="Return Home to see the questionnaires available to you." action={<ButtonLink href="#/home" variant="brand">Return Home</ButtonLink>} />;
  if (activeSession) return <Questionnaire session={activeSession} onClose={(reason) => { if (onCloseQuestionnaire?.(reason) !== false) setActiveSessionId(null); }} onBusyChange={onBusyChange} onObservationDateChange={onObservationDateChange} onUnsavedResponseChange={onUnsavedResponseChange} />;
  if (autoStart && starting) return <p role="status" className="py-6 text-sm text-text-secondary">Opening your questionnaire...</p>;
  if (presentation === "submission" && (resultId || importId)) return <OriginalMeasurementSubmission patientId={patientId} resultId={resultId} importId={importId} domainKey={domainKey} onBusyChange={onBusyChange} />;

  return (
    <div className="space-y-6">
      {notice ? <div role="status" className="rounded-xl bg-info-light p-4 text-sm text-info">{notice}</div> : null}
      {user?.role === "clinician" && showPlan && sections === "all" ? <MeasurementPlanPanel patientId={patientId} /> : null}
      {user?.role === "clinician" && navigatorImportEnabled && sections !== "requests" && !resultId && !importId ? <NavigatorEvidenceImport patientId={patientId} /> : null}
      {sections === "all" && !familyOverview ? <><CheckInBurdenPanel patientId={patientId} /><ConsolidatedMeasurementTrajectories patientId={patientId} /></> : null}

      {sections !== "history" ? <RequestContainer role="region" aria-label="Questionnaire requests" className="min-w-0">
        {sections === "all" ? <SectionHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><SectionHeading>Measurements</SectionHeading><p className="mt-1 text-sm text-text-secondary">Youth, caregiver, parent, teacher and clinician perspectives remain separately attributed.</p></div>{hasSwan ? <Badge tone="warning">Interim SWAN</Badge> : hasRcads ? <Badge tone="info">RCADS-25</Badge> : null}</div><EvidenceInfo label="Why these measures matter" explanationKeys={["uc-04-adhd-symptom-scores","uc-05-parent-and-teacher-comparisons","uc-06-functional-impairment-scores","uc-07-emotional-wellbeing-scores","uc-14-clinical-global-impression"]} /></SectionHeader> : null}
        <RequestContent>
          {!requests.length ? <EmptyState className="mt-5" level={4} icon={ClipboardList} title="No questionnaires requested" description={user?.role === "clinician" ? "Request a measure to start collecting responses. Each questionnaire will appear here with the person reporting, due date and status." : "Questionnaires assigned to you will appear here with their due date and status. Your care team manages these requests."} action={user?.role === "clinician" ? <RequestMeasureAction patientId={patientId} variant="brand" /> : undefined} /> : <RecordTimeline label="Questionnaire requests">{visibleRequests.map((request) => {
            const draft = resumableSession(request);
            const definition = state.instrumentDefinitions.find(({ id }) => id === request.instrumentDefinitionId)?.definition;
            const isRcads = definition?.scoring.method === "rcads25_raw_tscore";
            const canComplete = request.status !== "draft" && isOpenRequest(request) && ((user?.role === "family" && request.respondent === "parent") || (user?.role === "clinician" && request.respondent === "child"));
            const selectedNorm = normContext[request.id] ?? { gradeBand: "", normGender: "" };
            const planVersion = state.measurementPlanVersions.find((version) => version.id === request.planVersionId);
            return <RecordTimelineEntry key={request.id} title={request.displayName} date={request.dueDate} dateLabel="Due" dateFallback={request.dueLabel || "No due date recorded"} kind={requestKindLabels[request.requestKind]} informant={respondentLabels[request.respondent]} headingLevel={sections === "all" || user?.role === "family" ? 3 : 4}
              badgePlacement="metadata" badge={<Badge tone={draft ? "info" : request.status === "completed" ? "success" : ["issued", "pending", "overdue"].includes(request.status) ? "warning" : ["cancelled", "expired", "draft"].includes(request.status) ? "neutral" : "info"}>{draft ? "In progress" : requestStatusLabel(request.status)}</Badge>}
              source={request.requestKind === "plan" ? "Monitoring plan" : `${requestKindLabels[request.requestKind]} request`} sourceRecordKey={request.id} sourceLabel="Request details"
              actions={sections === "requests" && user?.role === "clinician" ? <QuestionnaireRequestControls request={request} embedded compact className="mt-0" onBusyChange={(busy) => setPendingRequests((current) => current[request.id] === busy ? current : { ...current, [request.id]: busy })} /> : undefined}
              sourceDetails={<LabelValueList columns={1}><LabelValue label="Instrument version">{request.instrumentVersion}</LabelValue>{request.issuedAt ? <LabelValue label="Issued">{displayDate(request.issuedAt)}</LabelValue> : null}{request.completedAt ? <LabelValue label="Completed">{displayDate(request.completedAt)}</LabelValue> : null}{planVersion ? <LabelValue label="Monitoring plan version">{planVersion.version}</LabelValue> : null}</LabelValueList>}>
              {canComplete ? <><Button disabled={hasPendingRequest || starting} onClick={() => draft ? setActiveSessionId(draft.id) : void start(request.id, request.respondent)}>{draft ? "Resume" : request.respondent === "child" ? "Start facilitated" : "Start"}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Button>
              {isRcads && canComplete && !draft ? <div className="mt-4 grid gap-3 rounded-xl bg-workspace-bg p-4 sm:grid-cols-2"><label className="text-sm font-semibold">US grade reference band<Select className="mt-2" value={selectedNorm.gradeBand} onChange={(event) => setNormContext((current) => ({ ...current, [request.id]: { ...selectedNorm, gradeBand: event.target.value } }))}><option value="">Choose a grade band</option>{["3-4","5-6","7-8","9-10","11-12"].map((value) => <option key={value} value={value}>Grades {value}</option>)}</Select></label><label className="text-sm font-semibold">Published norm reference group<Select className="mt-2" value={selectedNorm.normGender} onChange={(event) => setNormContext((current) => ({ ...current, [request.id]: { ...selectedNorm, normGender: event.target.value } }))}><option value="">Choose a reference group</option><option value="boys">Boys</option><option value="girls">Girls</option></Select></label><p className="text-xs text-text-secondary sm:col-span-2">These fields select UCLA's published US reference table. They do not change the person's recorded identity and do not provide a clinical interpretation.</p></div> : null}
              </> : null}
            </RecordTimelineEntry>;
          })}</RecordTimeline>}
          {sections === "all" && requests.length > 6 ? <Button variant="ghost" onClick={() => setShowAllRequests((value) => !value)}>{showAllRequests ? "Show fewer requests" : `Show all ${requests.length} requests`}</Button> : null}
          {hasSwan ? <p className="mt-5 rounded-xl border border-warning/20 bg-warning-light p-4 text-sm text-warning">SWAN remains an interim instrument with its own identity and scoring. It is not SNAP-5 and the two are never combined.</p> : null}
        </RequestContent>
      </RequestContainer> : null}

      {sections !== "requests" ? <HistoryContainer className={familyOverview ? undefined : "contents"}>{familyOverview ? <><summary>Results and past responses</summary><div className="mt-5 space-y-6"><CheckInBurdenPanel patientId={patientId} /><ConsolidatedMeasurementTrajectories patientId={patientId} /></div></> : null}<section aria-label="Measurement history" className="min-w-0">
        <header><HistoryHeading className="font-serif text-2xl text-heading">Measurement history</HistoryHeading><EvidenceInfo explanationKey="uc-09-baseline-measurements" /></header>
        <div>
          {!results.length && !imports.length ? <EmptyState compact level={sections === "all" ? 3 : 4} className="border-t-0" icon={History} title={resultId || importId ? "This submission is no longer available." : "No measurements have been collected or imported yet."} description={resultId || importId ? "Return to all submissions to view the records available for this client." : "Collected results and imported measurements will appear here with their original dates, responses and sources."} /> : null}
          {results.length || imports.length ? <RecordTimeline label="Measurement history">
          {imports.map((item) => {
            const original = item.originalImport as any;
            const baseline = baselines.find(({ measurementImportId }) => measurementImportId === item.importId);
            return <RecordTimelineEntry key={item.importId} title={original?.instrument?.displayName ?? item.instrumentKey.toUpperCase()} informant={String(original?.informant?.displayLabel ?? item.informantIdentity?.displayLabel ?? item.respondent)} date={original?.measuredAt ?? item.measuredAt ?? original?.recordedAt ?? item.recordedAt ?? item.importedAt} kind="Historical import" source="Historical import" sourceRecordKey={item.importId} sourceDisclosure={user?.role === "family" ? <Disclosure className="mt-3"><summary>Source details</summary><p className="mt-3">Source: Historical import</p><p className="break-all text-xs">Record reference: {item.importId}</p><p className="mt-2">Original instrument: {item.instrumentKey}, version {item.instrumentVersion}.</p>{original?.scoring ? <p className="mt-2">Scoring method: {original.scoring.methodologyKey}, version {original.scoring.methodologyVersion}.</p> : null}{original?.sharingAuthorisation ? <p className="mt-2">Sharing authorised by {original.sharingAuthorisation.grantedByRole} under reference {original.sharingAuthorisation.reference}.</p> : null}</Disclosure> : undefined} headingLevel={sections === "all" ? 3 : 5} badge={baseline ? <Badge tone="success">{baseline.baselineType.replaceAll("_", " ")}</Badge> : undefined}>
              <p>{user?.role === "family" ? "Recorded at the original source" : `Original source: ${item.instrumentKey} ${item.instrumentVersion}. Measured at source`} on {dateLabel(original?.measuredAt ?? original?.recordedAt ?? item.importedAt)}.</p>
              {user?.role !== "family" && original?.scoring ? <p className="mt-2">Scoring provenance: {original.scoring.methodologyKey} · {original.scoring.methodologyVersion}. Missing responses treated as zero: no.</p> : null}
              {user?.role !== "family" && original?.sharingAuthorisation ? <p className="mt-2">Sharing authorised by {original.sharingAuthorisation.grantedByRole} under reference {original.sharingAuthorisation.reference}.</p> : null}
              <ResponseDetails responses={original?.responses ?? []} />
              {user?.role === "clinician" && !baseline ? <MeasurementBaselineActions patientId={patientId} source={{ measurementImportId: item.importId }} onBusyChange={(busy) => setPendingBaselines((current) => current[item.importId] === busy ? current : { ...current, [item.importId]: busy })} /> : null}
            </RecordTimelineEntry>;
          })}
          {results.map((result) => {
            const session = sessions.find(({ id }) => id === result.sessionId);
            const definition = state.instrumentDefinitions.find(({ key, version }) => key === result.instrumentKey && version === result.instrumentVersion)?.definition;
            const baseline = baselines.find(({ resultId }) => resultId === result.id);
            return <RecordTimelineEntry key={result.id} title={definition?.displayName ?? result.instrumentKey.toUpperCase()} informant={result.raterLabel ?? result.informant} date={result.observedOn} kind={result.sourceKind === "historical_import" ? "Historical import" : "Collected in Threadline"} source={result.sourceKind === "historical_import" ? "Historical import" : "Collected in Threadline"} sourceRecordKey={result.id} sourceDisclosure={user?.role === "family" ? <Disclosure className="mt-3"><summary>Result details</summary><p className="mt-3">Source: {result.sourceKind === "historical_import" ? "Historical import" : "Collected in Threadline"}</p><p className="break-all text-xs">Record reference: {result.id}</p><p className="mt-2">Instrument version {result.instrumentVersion}.</p><p className="mt-2">Derived using {result.scoringKey}, version {result.scoringVersion}.</p></Disclosure> : undefined} headingLevel={sections === "all" ? 3 : 5} badge={baseline ? <Badge tone="success">{baseline.baselineType.replaceAll("_", " ")}</Badge> : undefined}>
              <div className="grid gap-2 sm:grid-cols-2">{Object.entries(result.values).map(([key, value]) => <div key={key} className="rounded-lg bg-primary-light p-3"><p className="text-xs text-text-secondary">{domainLabel(definition, key)}</p><p className="mt-1 text-lg font-semibold text-heading">{value.toFixed(2)}</p></div>)}</div>
              <p className="mt-3">{user?.role === "family" ? "These are recorded questionnaire results. A change does not show that a treatment caused it." : <>Derived using {result.scoringKey}, version {result.scoringVersion}. This is a recorded change measure, not proof of treatment effect.</>}</p>
              <ResponseDetails responses={session?.responses ?? []} definition={definition} />
              {user?.role === "clinician" && !baseline ? <MeasurementBaselineActions patientId={patientId} source={{ resultId: result.id }} onBusyChange={(busy) => setPendingBaselines((current) => current[result.id] === busy ? current : { ...current, [result.id]: busy })} /> : null}
            </RecordTimelineEntry>;
          })}
          </RecordTimeline> : null}
        </div>
      </section>

      {!resultId && !importId ? <section aria-label="Historical evidence" className="min-w-0">
        <header><HistoryHeading className="font-serif text-2xl text-heading">Historical evidence</HistoryHeading></header>
        <div className="mt-4">
          <div className="flex flex-wrap gap-3">{evidence.length || sections === "all" ? <Badge tone="info">{evidence.length} Evidence Package{evidence.length === 1 ? "" : "s"}</Badge> : null}{imports.length || sections === "all" ? <Badge tone="info">{imports.length} measurement import{imports.length === 1 ? "" : "s"}</Badge> : null}</div>{sections === "history" && !evidence.length && !imports.length ? <EmptyState compact level={4} className="border-t-0" icon={Upload} title="No imported evidence yet" description={user?.role === "family" ? "Results shared from another source will appear here with their original dates and sources." : "Preview an Evidence Package or a synthetic ecosystem measurement below. Imported records keep their original dates and sources."} /> : null}
          {user?.role !== "family" ? <p className="mt-4 text-sm text-text-secondary">Imports require exact patient matching, a versioned contract, a verified checksum, authorised transfer scope, and duplicate-safe source identifiers.</p> : null}
          {evidence.map((item) => <EvidencePackageHistory key={item.packageId} item={item} patientId={patientId} />)}
          <div className="mt-5"><EvidenceImportActions patientId={patientId} onBusyChange={onBusyChange} /></div>
        </div>
      </section> : null}</HistoryContainer> : null}
    </div>
  );
}

function Questionnaire({ session, onClose, onBusyChange, onObservationDateChange, onUnsavedResponseChange }: { session: MeasurementSession; onClose(reason: "close" | "submitted"): void; onBusyChange?(busy: boolean): void; onObservationDateChange?(dirty: boolean): void; onUnsavedResponseChange?(dirty: boolean): void }) {
  const { state, user, saveMeasurementResponse, submitMeasurementSession } = useDemo();
  const family = user?.role === "family";
  const stored = state.measurementSessions.find(({ id }) => id === session.id) ?? session;
  const definitionRecord = state.instrumentDefinitions.find(({ key, version }) => key === stored.instrumentKey && version === stored.instrumentVersion);
  const definition = definitionRecord?.definition;
  const [index, setIndex] = useState(() => Math.min(stored.responses.length, Math.max((definition?.items.length ?? 1) - 1, 0)));
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [failedResponse, setFailedResponse] = useState<MeasurementResponse | null>(null);
  useEffect(() => { onBusyChange?.(saving); return () => onBusyChange?.(false); }, [saving, onBusyChange]);
  useEffect(() => { onUnsavedResponseChange?.(Boolean(failedResponse)); return () => onUnsavedResponseChange?.(false); }, [failedResponse, onUnsavedResponseChange]);
  const [notice, setNotice] = useState<string | null>(null);
  const [observedOn, setObservedOn] = useState(localCalendarDate);
  const initialObservationDate = useRef(observedOn);
  useEffect(() => { onObservationDateChange?.(observedOn !== initialObservationDate.current); return () => onObservationDateChange?.(false); }, [observedOn, onObservationDateChange]);
  const answered = useMemo(() => stored.responses.filter(({ state }) => state === "answered").length, [stored.responses]);
  if (!definition) return <Section><SectionContent className=""><p>Frozen instrument definition is unavailable.</p><ModalActions cancelLabel={null}><Button onClick={() => onClose("close")}>Back</Button></ModalActions></SectionContent></Section>;
  const item = definition.items[index];
  const response = failedResponse?.itemKey === item.key ? failedResponse : stored.responses.find(({ itemKey }) => item.key === itemKey);
  const isRcads = definition.scoring.method === "rcads25_raw_tscore";
  const responseComplete = isRcads ? stored.responses.length === definition.items.length : answered === definition.items.length;
  const incompleteIndex = definition.items.findIndex((entry) => !stored.responses.some((entryResponse) => entryResponse.itemKey === entry.key && (isRcads || entryResponse.state === "answered")));
  const missingLabels: Record<Exclude<ResponseState, "answered">, string> = { nil: "No answer provided", not_applicable: "Does not apply", not_collected: "Information not collected" };

  async function save(responseState: ResponseState, rawValue: ResponseValue) {
    if (savingRef.current) return;
    const attempt = { itemKey: item.key, state: responseState, rawValue };
    savingRef.current = true; setSaving(true); setNotice(null);
    try { await saveMeasurementResponse(stored.id, item.key, responseState, rawValue); setFailedResponse(null); }
    catch (error) { setFailedResponse(attempt); setNotice(message(error)); }
    finally { savingRef.current = false; setSaving(false); }
  }

  async function submit() {
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setNotice(null);
    try { await submitMeasurementSession(stored.id, observedOn); onClose("submitted"); }
    catch (error) { setNotice(message(error)); setSaving(false); }
    finally { savingRef.current = false; }
  }

  return <Section className={family ? "family-questionnaire-form" : undefined}>
    <SectionHeader><div className="family-questionnaire-form-header"><Badge tone="info">{stored.informant}</Badge><SectionHeading className="mt-3">{definition.displayName}</SectionHeading><p className="mt-2 text-sm text-text-secondary">Item {index + 1} of {definition.items.length} · {answered} answered</p></div></SectionHeader>
    <SectionContent>
      <FamilyProgressBar className="family-questionnaire-answer-progress" label="Questions answered" value={answered} max={definition.items.length} />
      {index === 0 && definition.instructions.length ? <div className="family-questionnaire-instructions mt-6 rounded-xl bg-info-light p-4 text-sm text-info">{definition.instructions.join(" ")}</div> : null}
      <div className="family-questionnaire-item mt-7"><QuestionItemRenderer item={item} response={response} promptPrefix={definition.key === "swan" ? "Compared with other children the same age, how well does this child:" : undefined} readOnly={saving} onAnswer={(value) => void save("answered", value)} /></div>
      {index === definition.items.length - 1 && definition.completionText?.length ? <div className="mt-5 space-y-2 rounded-xl bg-workspace-bg p-4 text-xs text-text-secondary">{definition.completionText.map((text) => <p key={text}>{text}</p>)}</div> : null}
      <Disclosure className="mt-5 py-4"><summary>Cannot provide an answer</summary><p className="mt-2 text-sm text-text-secondary">{family ? "You can record why you could not answer and return to this question later. Missing answers are kept separate from a rating of zero." : "Record why this response is missing. Missing responses are never converted to zero."} {isRcads ? "UCLA's published rules determine whether a result can be calculated from the answers provided." : "You will need to answer every required question before you can submit this questionnaire."}</p><div className="mt-3 flex flex-wrap gap-2">{(isRcads ? ["nil", "not_collected"] as const : ["nil", "not_applicable", "not_collected"] as const).map((responseState) => <Button key={responseState} variant="secondary" disabled={saving} aria-pressed={response?.state === responseState} onClick={() => void save(responseState, null)}>{family ? missingLabels[responseState] : responseState.replaceAll("_", " ")}</Button>)}</div></Disclosure>
      {notice ? <p role="alert" className="mt-4 rounded-xl bg-error-light p-3 text-sm text-error">{notice}</p> : null}
      {failedResponse ? <div className="mt-3 flex flex-wrap items-center gap-3"><p className="text-sm text-error">Your latest answer has not been saved. Keep this page open and try again.</p><Button variant="secondary" disabled={saving} onClick={() => void save(failedResponse.state, failedResponse.rawValue)}>Retry saving answer</Button></div> : null}
      {family && index === definition.items.length - 1 && !responseComplete ? <div className="mt-4 rounded-xl bg-info-light p-4"><p className="text-sm text-info">{isRcads ? "Some questions still need a response or a reason why you could not answer." : "Some questions do not have an answer yet. Review them before submitting, or save and return later."}</p><Button variant="link" disabled={saving || Boolean(failedResponse)} onClick={() => setIndex(Math.max(0, incompleteIndex))}>Review unanswered questions</Button></div> : null}
      {index === definition.items.length - 1 ? <label className="mt-5 block text-sm font-semibold text-heading">Observation date<Input aria-label="Observation date" type="date" value={observedOn} onChange={(event) => setObservedOn(event.target.value)} disabled={saving} className="mt-2" /></label> : null}
      <ModalActions busy={saving} cancelLabel={null}>
        <div role="status" aria-live="polite" className="mr-auto flex items-center gap-2 text-sm text-text-secondary">{saving ? <Clock3 className="h-4 w-4" /> : <Save className="h-4 w-4" />} {saving ? "Saving..." : failedResponse ? "Answer not saved" : stored.responses.length ? `Saved ${dateTimeLabel(stored.savedAt)}` : "No answers saved yet"}</div>
        <Button variant="ghost" disabled={saving} onClick={() => onClose("close")}>Save and close</Button>
        <Button variant="secondary" disabled={index === 0 || saving || Boolean(failedResponse)} onClick={() => setIndex((value) => value - 1)}>Previous</Button>
        {index < definition.items.length - 1 ? <Button disabled={!response || saving || Boolean(failedResponse)} onClick={() => setIndex((value) => value + 1)}>Next</Button> : <Button disabled={!responseComplete || saving || Boolean(failedResponse)} onClick={() => void submit()}><FileCheck2 className="h-4 w-4" /> Submit</Button>}
      </ModalActions>
      <p className="mt-5 text-xs text-text-secondary">{definition.sourceCitation} Private synthetic demonstrator use only.</p>
    </SectionContent>
  </Section>;
}

function ResponseDetails({ responses, definition }: { responses: any[]; definition?: InstrumentDefinition }) {
  return <Disclosure className="mt-3 py-3"><summary>Inspect original responses</summary><div className="mt-3 space-y-2">{responses.map((response) => <div key={response.itemKey} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-divider pb-2 last:border-0"><span>{definition?.items.find(({ key }) => key === response.itemKey)?.prompt ?? response.itemKey}</span><span className="font-semibold text-heading">{response.state === "answered" ? String(response.rawValue) : response.state.replaceAll("_", " ")}</span></div>)}</div></Disclosure>;
}

function domainLabel(definition: InstrumentDefinition | undefined, key: string) {
  const rcadsLabels: Record<string, string> = { depression_raw: "Depression raw score", anxiety_raw: "Anxiety raw score", total_raw: "Combined raw score", depression_t: "Depression T-score", anxiety_t: "Anxiety T-score", total_t: "Combined T-score" };
  return rcadsLabels[key] ?? definition?.domains.find((domain) => domain.key === key)?.label ?? key.replaceAll("_", " ");
}
function dateLabel(value: string) { return new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }); }
function dateTimeLabel(value: string) { return new Date(value).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }); }
function message(error: unknown) { return error instanceof Error ? error.message : "The operation could not be completed."; }
