import { Disclosure } from "../ui/disclosure";
import { Select, Textarea, Checkbox } from "../ui/input";
import { CheckCircle2, Clock3, Save, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { InstrumentDefinition, ResponseState, ResponseValue } from "../domain/instrument";
import type { StoredMeasurementResponse } from "../domain/model";
import { supabase } from "../lib/supabase";
import { sentenceLabel } from "../domain/story";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Section, SectionContent, SectionHeader } from "../ui/section";
import { QuestionItemRenderer } from "./QuestionItemRenderer";

interface InvitationView {
  patientGivenName: string;
  requestedBy: string;
  recipientRole: "teacher" | "child";
  recipientDescription: string;
  expiresAt: string;
  status: string;
  definition: InstrumentDefinition;
  sessionId: string | null;
  sessionStatus: string | null;
  savedAt: string | null;
  responses: StoredMeasurementResponse[];
  participationNotice: { key: string; version: number; content: string; contentHash: string } | null;
}

export function ExternalCollection({ token }: { token: string }) {
  const [view, setView] = useState<InvitationView | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [responses, setResponses] = useState<StoredMeasurementResponse[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [completionMode, setCompletionMode] = useState<"independent" | "with_help">("independent");
  const [assistantRole, setAssistantRole] = useState<"caregiver" | "educator" | "other">("caregiver");
  const [assistanceType, setAssistanceType] = useState<"reading" | "navigation" | "data_entry" | "other">("reading");
  const [responsesEnteredBy, setResponsesEnteredBy] = useState<"respondent" | "assistant">("respondent");
  const [assentConfirmed, setAssentConfirmed] = useState(false);
  const [sharingAcknowledged, setSharingAcknowledged] = useState(false);
  const [teacherNoticeAcknowledged, setTeacherNoticeAcknowledged] = useState(false);
  const [childNoticeAcknowledged, setChildNoticeAcknowledged] = useState(false);
  const [schoolSupports, setSchoolSupports] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Monitor · Questionnaire";
    if (!supabase) { setError("Threadline is not configured."); setLoading(false); return; }
    void supabase.rpc("get_collection_invitation", { p_token: token }).then(({ data, error: rpcError }) => {
      if (rpcError) setError(rpcError.message);
      else {
        const next = data as InvitationView;
        setView(next); setSessionId(next.sessionId); setResponses(next.responses ?? []);
        setIndex(Math.min(next.responses?.length ?? 0, Math.max(next.definition.items.length - 1, 0)));
      }
      setLoading(false);
    });
  }, [token]);

  const answered = useMemo(() => responses.filter(({ state }) => state === "answered").length, [responses]);
  const recorded = responses.length;

  async function begin() {
    if (!supabase) return;
    setSaving(true); setError(null);
    const participationContext = {
      completionMode,
      assistantRole: completionMode === "with_help" ? assistantRole : null,
      assistanceType: completionMode === "with_help" ? assistanceType : null,
      responsesEnteredBy: completionMode === "with_help" ? responsesEnteredBy : "respondent",
      wordingUnchanged: true,
      ...(view?.recipientRole === "child" ? { assentConfirmed, sharingAcknowledged, participationNoticeAcknowledged: childNoticeAcknowledged, participationNoticeVersion: view.participationNotice?.version, participationNoticeHash: view.participationNotice?.contentHash } : {}),
      ...(view?.recipientRole === "teacher" ? { participationNoticeAcknowledged: teacherNoticeAcknowledged, participationNoticeVersion: view.participationNotice?.version, participationNoticeHash: view.participationNotice?.contentHash } : {}),
      patientScoped: true,
    };
    const { data, error: rpcError } = await supabase.rpc("start_invited_measurement_session", { p_token: token, p_assistance: participationContext });
    if (rpcError) setError(rpcError.message); else setSessionId(data as string);
    setSaving(false);
  }

  async function save(itemKey: string, state: ResponseState, rawValue: ResponseValue) {
    if (!supabase || !sessionId) return;
    setSaving(true); setError(null);
    const { error: rpcError } = await supabase.rpc("save_invited_measurement_response", { p_token: token, p_item_key: itemKey, p_state: state, p_raw_value: rawValue });
    if (rpcError) setError(rpcError.message);
    else setResponses((current) => [...current.filter((item) => item.itemKey !== itemKey), { itemKey, state, rawValue, savedAt: new Date().toISOString() }]);
    setSaving(false);
  }

  async function submit() {
    if (!supabase) return;
    setSaving(true); setError(null);
    if (view?.recipientRole === "teacher") {
      const { error: supportError } = await supabase.rpc("save_invited_teacher_school_supports", { p_token: token, p_supports: schoolSupports });
      if (supportError) { setError(supportError.message); setSaving(false); return; }
    }
    const { error: rpcError } = await supabase.rpc("submit_invited_measurement_session", { p_token: token, p_observed_on: new Date().toISOString().slice(0, 10) });
    if (rpcError) setError(rpcError.message);
    else {
      window.history.replaceState({}, "", window.location.pathname);
      setSubmitted(true);
    }
    setSaving(false);
  }

  if (loading) return <Page><p className="text-sm text-text-secondary">Checking this secure link...</p></Page>;
  if (error && !view) return <Page><h1 className="font-serif text-3xl text-heading">This link is unavailable</h1><p className="mt-3 text-text-secondary">{error}</p><p className="mt-4 text-sm text-text-secondary">Ask the requesting clinician for a new link.</p></Page>;
  if (submitted) return <Page><CheckCircle2 className="h-10 w-10 text-success" /><h1 className="mt-5 font-serif text-3xl text-heading">Response received</h1><p className="mt-3 text-text-secondary">Your response has been securely submitted. You can close this window.</p></Page>;
  if (!view) return null;

  if (!sessionId) return <Page>
    <Badge tone="info">{sentenceLabel(view.recipientRole)} questionnaire</Badge>
    <h1 className="mt-4 font-serif text-3xl text-heading">A questionnaire for {view.patientGivenName}</h1>
    <p className="mt-3 text-text-secondary">{view.requestedBy} has asked you to complete {view.definition.displayName}. Your answers will be shared with {view.recipientDescription.toLowerCase()}.</p>
    <div className="mt-5 rounded-xl bg-primary-light p-4 text-sm text-text-secondary"><div className="flex gap-3"><ShieldCheck className="h-5 w-5 shrink-0 text-primary" /><p>This link is scoped to one questionnaire. It does not provide access to the patient record.</p></div><p className="mt-3">Expires {dateLabel(view.expiresAt)}.</p></div>
    {view.recipientRole === "child" ? <div className="mt-5 rounded-xl border border-warning/30 bg-warning-light p-4 text-sm text-warning"><p className="font-semibold">Before you continue</p><p className="mt-1">This service is not watched continuously. If you are in danger right now, call 000. If something is worrying or upsetting you, tell a trusted adult.</p></div> : null}
    {view.recipientRole === "child" ? <fieldset className="mt-5 space-y-3 rounded-xl border border-divider p-4"><legend className="px-1 text-sm font-semibold text-heading">Your choice and your information</legend>{view.participationNotice ? <p className="text-sm text-text-secondary">{view.participationNotice.content}</p> : null}<label className="flex gap-3 text-sm text-text-secondary"><Checkbox  checked={assentConfirmed} onChange={(event) => setAssentConfirmed(event.target.checked)} /> I understand this is my choice and I agree to take part.</label><label className="flex gap-3 text-sm text-text-secondary"><Checkbox  checked={sharingAcknowledged} onChange={(event) => setSharingAcknowledged(event.target.checked)} /> I understand the requesting clinician and authorised care team will receive my answers.</label><label className="flex gap-3 text-sm text-text-secondary"><Checkbox  checked={childNoticeAcknowledged} onChange={(event) => setChildNoticeAcknowledged(event.target.checked)} /> I have read and understood this participation information.</label></fieldset> : null}
    {view.recipientRole === "child" && !view.participationNotice ? <ErrorMessage text="The current youth participation information is unavailable. Ask the requesting clinician for help." /> : null}
    {view.recipientRole === "teacher" && view.participationNotice ? <fieldset className="mt-5 space-y-3 rounded-xl border border-divider p-4"><legend className="px-1 text-sm font-semibold text-heading">Participation notice</legend><p className="text-sm text-text-secondary">{view.participationNotice.content}</p><label className="flex gap-3 text-sm text-text-secondary"><Checkbox  checked={teacherNoticeAcknowledged} onChange={(event) => setTeacherNoticeAcknowledged(event.target.checked)} /> I acknowledge teacher participation notice version {view.participationNotice.version} and choose to take part.</label></fieldset> : null}
    {view.recipientRole === "teacher" && !view.participationNotice ? <ErrorMessage text="The current teacher participation notice is unavailable. Ask the requesting clinician for help." /> : null}
    <fieldset className="mt-5 space-y-3 rounded-xl border border-divider p-4"><legend className="px-1 text-sm font-semibold text-heading">How this questionnaire will be completed</legend><label className="block text-sm font-semibold text-heading">Completion mode<Select className="mt-2" value={completionMode} onChange={(event) => { const value = event.target.value as "independent" | "with_help"; setCompletionMode(value); if (value === "independent") setResponsesEnteredBy("respondent"); }}><option value="independent">Independently</option><option value="with_help">With practical help</option></Select></label>{completionMode === "with_help" ? <div className="grid gap-3 sm:grid-cols-3"><label className="text-sm font-semibold text-heading">Helper role<Select className="mt-2" value={assistantRole} onChange={(event) => setAssistantRole(event.target.value as typeof assistantRole)}><option value="caregiver">Caregiver</option><option value="educator">Educator</option><option value="other">Other</option></Select></label><label className="text-sm font-semibold text-heading">Help provided<Select className="mt-2" value={assistanceType} onChange={(event) => setAssistanceType(event.target.value as typeof assistanceType)}><option value="reading">Reading</option><option value="navigation">Navigation</option><option value="data_entry">Data entry</option><option value="other">Other practical help</option></Select></label><label className="text-sm font-semibold text-heading">Responses entered by<Select className="mt-2" value={responsesEnteredBy} onChange={(event) => setResponsesEnteredBy(event.target.value as typeof responsesEnteredBy)}><option value="respondent">Respondent</option><option value="assistant">Helper</option></Select></label></div> : null}<p className="text-xs text-text-secondary">A helper may read, navigate or enter the respondent's answers. They must not explain, reword or choose an answer. The respondent and helper remain separately attributed.</p></fieldset>
    {error ? <ErrorMessage text={error} /> : null}
    <Button className="mt-6" disabled={saving || (view.recipientRole === "child" && (!assentConfirmed || !sharingAcknowledged || !childNoticeAcknowledged || !view.participationNotice)) || (view.recipientRole === "teacher" && (!teacherNoticeAcknowledged || !view.participationNotice))} onClick={() => void begin()}>Begin questionnaire</Button>
  </Page>;

  const item = view.definition.items[index];
  const response = responses.find(({ itemKey }) => itemKey === item.key);
  const isRcads = view.definition.scoring.method === "rcads25_raw_tscore";
  return <Page wide>
    <div className="flex flex-wrap items-start justify-between gap-4"><div><Badge tone="info">{view.recipientRole}</Badge><h1 className="mt-3 font-serif text-3xl text-heading">{view.definition.displayName}</h1><p className="mt-2 text-sm text-text-secondary">Item {index + 1} of {view.definition.items.length} · {answered} answered</p></div><div className="flex items-center gap-2 text-sm text-text-secondary">{saving ? <Clock3 className="h-4 w-4" /> : <Save className="h-4 w-4" />} {saving ? "Saving..." : "Saved automatically"}</div></div>
    <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-primary-light"><div className="h-full bg-primary" style={{ width: `${((index + 1) / view.definition.items.length) * 100}%` }} /></div>
    {index === 0 ? <div className="mt-6 rounded-xl bg-info-light p-4 text-sm text-info">{view.definition.instructions.join(" ")}</div> : null}
    <div className="mt-7"><QuestionItemRenderer item={item} response={response} promptPrefix={view.definition.key === "swan" ? "Compared with other children the same age, how well does this child:" : undefined} readOnly={saving} onAnswer={(value) => void save(item.key, "answered", value)} /></div>
    {index === view.definition.items.length - 1 && view.definition.completionText?.length ? <div className="mt-5 space-y-2 rounded-xl bg-workspace-bg p-4 text-xs text-text-secondary">{view.definition.completionText.map((text) => <p key={text}>{text}</p>)}</div> : null}
    {index === view.definition.items.length - 1 && view.recipientRole === "teacher" ? <label className="mt-5 block text-sm font-semibold text-heading">Supports and adjustments currently provided at school (optional)<Textarea value={schoolSupports} onChange={(event) => setSchoolSupports(event.target.value)} maxLength={2000} className="mt-2" placeholder="For example, seating arrangements, movement breaks, additional time, visual schedules, organisational aids or learning assistance." /><span className="mt-1 block text-xs font-normal text-text-secondary">Record current context only. Threadline does not interpret this information or make a recommendation.</span></label> : null}
    <Disclosure className="mt-5 py-4"><summary>Cannot provide an answer</summary><p className="mt-2 text-sm text-text-secondary">Missing responses remain explicit and are never converted to zero. {isRcads ? "Published proration limits are applied only when the response remains scoreable." : "Every required item must otherwise be answered."}</p><div className="mt-3 flex flex-wrap gap-2">{(isRcads ? ["nil", "not_collected"] as const : ["nil", "not_applicable", "not_collected"] as const).map((state) => <Button key={state} variant="secondary" onClick={() => void save(item.key, state, null)}>{state.replaceAll("_", " ")}</Button>)}</div></Disclosure>
    {error ? <ErrorMessage text={error} /> : null}
    <div className="mt-7 flex justify-between gap-3"><Button variant="secondary" disabled={index === 0 || saving} onClick={() => setIndex((value) => value - 1)}>Previous</Button>{index < view.definition.items.length - 1 ? <Button disabled={!response || saving} onClick={() => setIndex((value) => value + 1)}>Next</Button> : <Button disabled={(isRcads ? recorded : answered) !== view.definition.items.length || saving} onClick={() => void submit()}>Submit response</Button>}</div>
    <p className="mt-6 text-xs text-text-secondary">Private synthetic evaluation environment.</p>
  </Page>;
}

function Page({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return <main className="min-h-screen bg-workspace-bg px-4 py-8"><div className={`mx-auto ${wide ? "max-w-3xl" : "max-w-xl"}`}><img src="/logo/threadline-logo.svg" alt="Threadline" className="mb-8 h-8 w-auto" /><Section><SectionHeader /><SectionContent className="">{children}</SectionContent></Section></div></main>;
}
function ErrorMessage({ text }: { text: string }) { return <p role="alert" className="mt-4 rounded-xl bg-error-light p-3 text-sm text-error">{text}</p>; }
function dateLabel(value: string) { return new Date(value).toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); }
