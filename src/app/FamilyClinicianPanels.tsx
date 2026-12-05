import { FamilySurface } from "../ui/family/surface";
import { InlineDisclosure } from "../ui/inline-disclosure";
import { Disclosure } from "../ui/disclosure";
import { FormActions, FormField, FormIntro } from "../ui/form";
import { FeedbackNotice, useFeedback } from "../ui/save-feedback";
import { ArrowUpRight, BookOpen, ExternalLink, MessageSquareText, Plus, Send } from "lucide-react";
import { type FormEvent, type RefObject, useEffect, useId, useRef, useState } from "react";
import { displayDate } from "../domain/longitudinal";
import { Badge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { DividerList, EmptyState, Section, SectionContent, SectionHeader } from "../ui/section";
import { RecordMetadata, RecordText } from "../ui/record-timeline";
import { RecordHeading } from "../ui/record-content";
import { RecordRow } from "../ui/record-row";
import { Input, Textarea, Select } from "../ui/input";
import { Modal, ModalActions } from "../ui/modal";
import "../family-communication.css";
import { EvidenceInfo } from "../ui/evidence-info";
import { useDemo } from "./use-demo";
import { useTransientDraft } from "./use-transient-draft";

export function FamilyClinicianPanels({ patientId }: { patientId: string }) {
  return <div className="mt-6 space-y-6"><CareCommunication patientId={patientId} /><ResourceLibrary patientId={patientId} /></div>;
}

export function CareCommunication({ patientId, appearance = "divider", showReadState = false }: { patientId: string; appearance?: "card" | "divider" | "page"; showReadState?: boolean }) {
  const divider = appearance !== "card";
  const demo = useDemo();
  const { notice, kind: noticeKind, setNotice } = useFeedback();
  const [composing, setComposing] = useState<string | null>(null);
  const composeTrigger = useRef<HTMLButtonElement>(null);
  const conversationTrigger = useRef<HTMLButtonElement>(null);
  const scope = `${demo.user?.id ?? "account"}:${patientId}`;
  const [selected, setSelected] = useState<{ scope: string; id: string } | null>(null);
  useEffect(() => { setSelected(null); setComposing(null); }, [scope]);
  const threads = demo.state.careCommunicationThreads.filter((item) => item.patientId === patientId);
  const family = demo.user?.role === "family";
  const patientName = demo.state.patients.find((item) => item.id === patientId)?.givenName ?? "your child";

  const messageHeader = <SectionHeader variant={appearance === "page" ? "page" : divider ? "divided" : "section"} heading="Messages"
      description={family ? `Messages in ${patientName}'s record are visible to your family and any connected care team.` : "Structured questions and clarifications within this client record."} icon={<MessageSquareText />}
      actions={<Button ref={composeTrigger} variant="secondary" aria-haspopup="dialog" onClick={(event) => { composeTrigger.current = event.currentTarget; setComposing(scope); }}>New message</Button>} />;

  return <Section className={divider ? "border-0" : undefined}>
    {family && appearance === "page" ? <FamilySurface className="family-message-header">{messageHeader}</FamilySurface> : messageHeader}
    <SectionContent variant={divider ? "divided" : "section"}>
      <FeedbackNotice tone="warning" className="mt-0"><strong>Not for urgent help.</strong> This area is not continuously monitored{family ? ". Messages stay inside Threadline; no email or text notification is sent." : ", does not triage messages, and does not send anything outside Threadline."}</FeedbackNotice>
      <FeedbackNotice tone={noticeKind}>{notice}</FeedbackNotice>
      {threads.length ? <DividerList className="mt-5 border-y border-divider">{threads.map((thread) => {
        const entries = demo.state.careCommunicationEntries.filter((entry) => entry.threadId === thread.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
        const latestDate = entries.at(-1)?.createdAt;
        const received = entries.filter((entry) => entry.authorId !== demo.user?.id).at(-1);
        const receipt = demo.state.messageReadReceipts?.find((item) => item.threadId === thread.id && item.userId === demo.user?.id);
        const unread = showReadState && received && (!receipt || receipt.readThroughAt < received.createdAt);
        const metadata = <><Badge tone="info" className="capitalize">{thread.communicationType.replaceAll("_", " ")}</Badge><span>· {entries.length} {entries.length === 1 ? "entry" : "entries"}</span>{latestDate ? <><span aria-hidden="true">·</span><time dateTime={latestDate}>{displayDate(latestDate)}</time></> : null}</>;
        const badges = <>{unread ? <Badge tone="warning">Unread</Badge> : null}{thread.status !== "open" ? <Badge tone="neutral" className="capitalize">{thread.status}</Badge> : null}</>;
        if (family) return <RecordRow key={thread.id} className="family-message-thread" density="compact" title={thread.subject} metadata={metadata} badge={badges} actionsPlacement="inline" actions={<Button variant="ghost" className="family-message-thread-open" aria-label={`Open conversation: ${thread.subject}`} aria-haspopup="dialog" onClick={(event) => { conversationTrigger.current = event.currentTarget; setSelected({ scope, id: thread.id }); }}><ArrowUpRight className="size-4" aria-hidden="true" /></Button>} />;
        return <Disclosure key={thread.id} className="border-t-0 py-5">
          <summary><RecordRow as="div" density="flush" title={thread.subject} actionsPlacement="inline" metadata={<>
              <Badge tone="info" className="capitalize">{thread.communicationType.replaceAll("_", " ")}</Badge>
              <span>· {entries.length} {entries.length === 1 ? "entry" : "entries"}</span>
              {latestDate ? <><span aria-hidden="true">·</span><time dateTime={latestDate}>{displayDate(latestDate)}</time></> : null}
            </>} badge={<>{unread ? <Badge tone="warning">Unread</Badge> : null}<Badge tone={thread.status === "open" ? "success" : "neutral"} className="capitalize">{thread.status}</Badge></>} /></summary>
          <div className="mt-4 space-y-4 border-t border-divider pt-4">
            <DividerList>{entries.map((entry) => <article key={entry.id} className="py-4 first:pt-0 last:pb-0">
              <RecordMetadata>{family && demo.state.users.find((item) => item.id === entry.authorId)?.displayName ? <span>{demo.state.users.find((item) => item.id === entry.authorId)!.displayName}</span> : null}<Badge tone="info" className="capitalize">{entry.authorRole}</Badge><span aria-hidden="true">·</span><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</time></RecordMetadata>
              <RecordText className="mt-2 max-w-prose">{entry.body}</RecordText>
            </article>)}</DividerList>
            {unread ? <FamilyMessageReceipt threadId={thread.id} /> : null}
            {thread.status === "open" ? <MessageReplyForm patientId={patientId} threadId={thread.id} family={family} onSaved={() => setNotice(family ? "Reply saved to this care conversation." : "Reply recorded in the patient-scoped thread.")} onClosed={() => setNotice("Thread closed.")} /> : null}
          </div>
        </Disclosure>;
      })}</DividerList> : <EmptyState className="mt-5 border-t-0" icon={MessageSquareText} title="No messages yet" description="Keep questions and clarifications together in this client record. Start with a subject and a message." action={<Button aria-haspopup="dialog" onClick={(event) => { composeTrigger.current = event.currentTarget; setComposing(scope); }}><Plus className="size-4" aria-hidden="true" />Start a message</Button>} />}
      {showReadState && threads.length ? <p className="mt-4 text-xs leading-5 text-text-secondary">Reading a message does not confirm understanding or action.</p> : null}
    </SectionContent>
    {selected?.scope === scope && threads.some((thread) => thread.id === selected.id) ? <MessageThreadDialog key={`${scope}:${selected.id}`} patientId={patientId} threadId={selected.id} showReadState={showReadState} returnFocusRef={conversationTrigger} onClose={() => setSelected(null)} onSaved={() => setNotice("Reply saved to this care conversation.")} onClosed={() => setNotice("Thread closed.")} /> : null}
    {composing === scope ? <NewMessageDialog patientId={patientId} returnFocusRef={composeTrigger} onClose={() => setComposing(null)} onCreated={() => { setComposing(null); setNotice(family ? "Message saved to this care conversation." : "In-app care communication recorded and audited."); }} /> : null}
  </Section>;
}

function useMessageReply({ patientId, threadId, family, onSaved, onClosed }: { patientId: string; threadId: string; family: boolean; onSaved(): void; onClosed(): void }) {
  const demo = useDemo();
  const [pending, setPending] = useState<"reply" | "close" | null>(null);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const draft = useTransientDraft({
    ownerId: demo.user?.id ?? "account", draftKey: `reply:${patientId}:${threadId}`,
    initialValue: "", isDirty: (value) => Boolean(value), busy: pending !== null,
    discardMessage: "Discard your unsaved reply and close this conversation?",
  });
  async function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true; setPending("reply"); setError("");
    try {
      await demo.replyCareCommunication(threadId, draft.value);
      draft.clear(); onSaved();
    } catch (cause) { setError(family ? "Your reply could not be saved. Your text is still here. Please try again." : message(cause)); }
    finally { saving.current = false; setPending(null); }
  }
  async function close() {
    if (saving.current || !draft.requestDiscard()) return;
    saving.current = true; setPending("close"); setError("");
    try { await demo.closeCareCommunication(threadId); onClosed(); }
    catch (cause) { setError(message(cause)); }
    finally { saving.current = false; setPending(null); }
  }
  return { pending, error, draft, reply, close };
}

type MessageReplyState = ReturnType<typeof useMessageReply>;

function MessageReplyEditor({ state, formId, busy = state.pending !== null, inDialog = false, children }: { state: MessageReplyState; formId?: string; busy?: boolean; inDialog?: boolean; children?: import("react").ReactNode }) {
  const hintId = useId();
  return <form id={formId} onSubmit={(event) => void state.reply(event)} className={inDialog ? "family-conversation-reply-editor space-y-4" : "max-w-prose space-y-4"} aria-busy={busy}>
    <fieldset disabled={busy} className="space-y-4">
      <FormField label="Reply" required><Textarea name="reply" required rows={inDialog ? 5 : undefined} placeholder={inDialog ? "Share an update or ask a question…" : undefined} aria-describedby={inDialog ? hintId : undefined} maxLength={2000} value={state.draft.value} onChange={(event) => state.draft.setValue(event.target.value)} /></FormField>
      {inDialog ? <RecordMetadata className="family-conversation-reply-help"><span id={hintId}>Your reply stays in this conversation.</span><span className="tabular-nums">{state.draft.value.length.toLocaleString("en-AU")} / 2,000 characters</span></RecordMetadata> : null}
      {state.draft.dirty ? <p className="text-sm text-text-secondary">Your unsaved reply stays here while you move between pages. It will be lost if you reload or close Threadline.</p> : null}
      {state.error ? <p role="alert" className="text-sm text-error">{state.error}</p> : null}
      {children}
    </fieldset>
  </form>;
}

function MessageReplyForm(props: { patientId: string; threadId: string; family: boolean; onSaved(): void; onClosed(): void }) {
  const state = useMessageReply(props);
  return <MessageReplyEditor state={state}><FormActions><Button type="submit"><Send className="size-4" aria-hidden="true" />{state.pending === "reply" ? props.family ? "Saving reply..." : "Recording reply..." : props.family ? "Save reply" : "Record reply"}</Button><Button variant="ghost" onClick={() => void state.close()}>{state.pending === "close" ? "Closing..." : "Close thread"}</Button></FormActions></MessageReplyEditor>;
}

function MessageThreadDialog({ patientId, threadId, showReadState, returnFocusRef, onClose, onSaved, onClosed }: { patientId: string; threadId: string; showReadState: boolean; returnFocusRef: RefObject<HTMLButtonElement | null>; onClose(): void; onSaved(): void; onClosed(): void }) {
  const demo = useDemo();
  const formId = useId();
  const [markingRead, setMarkingRead] = useState(false);
  const reply = useMessageReply({ patientId, threadId, family: true, onSaved, onClosed });
  const thread = demo.state.careCommunicationThreads.find((item) => item.id === threadId && item.patientId === patientId);
  const entries = demo.state.careCommunicationEntries.filter((entry) => entry.threadId === threadId).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const received = entries.filter((entry) => entry.authorId !== demo.user?.id).at(-1);
  const receipt = demo.state.messageReadReceipts?.find((item) => item.threadId === threadId && item.userId === demo.user?.id);
  const unread = Boolean(showReadState && received && (!receipt || receipt.readThroughAt < received.createdAt));
  const busy = reply.pending !== null || markingRead;
  if (!thread) return null;
  return <Modal title={thread.subject} context={demo.state.patients.find((item) => item.id === patientId)?.givenName} description="Messages stay in this child's record and are visible to your family and any connected care team." closeLabel="Close conversation" returnFocusRef={returnFocusRef} initialFocusSelector="[data-message-sender]" busy={busy} dirty={reply.draft.dirty} preserveDraftOnNavigate onNavigateAway={onClose} onClose={() => { reply.draft.clear(); onClose(); }}>
    <ModalActions cancelLabel="Close" busy={busy}>{thread.status === "open" ? <><Button variant="ghost" disabled={busy} onClick={() => void reply.close()}>{reply.pending === "close" ? "Closing..." : "Close thread"}</Button><Button type="submit" form={formId} disabled={busy || !reply.draft.value.trim()}><Send className="size-4" aria-hidden="true" />{reply.pending === "reply" ? "Saving reply..." : "Save reply"}</Button></> : null}</ModalActions>
    <RecordMetadata className="family-conversation-context"><span className="capitalize">{thread.communicationType.replaceAll("_", " ")}</span><span className="family-conversation-status">{unread ? <Badge tone="warning">Unread</Badge> : null}{thread.status !== "open" ? <Badge tone="neutral" className="capitalize">{thread.status}</Badge> : null}</span></RecordMetadata>
    <DividerList>{entries.map((entry) => {
      const author = demo.state.users.find((user) => user.id === entry.authorId)?.displayName.trim();
      const role = entry.authorRole === "clinician" ? "Clinician" : "Family";
      const headingId = `${formId}-${entry.id}-sender`;
      return <article key={entry.id} className="family-conversation-entry" aria-labelledby={headingId}>
        <header className="family-conversation-entry-header"><div className="min-w-0"><RecordHeading id={headingId} data-message-sender="" level={3} tabIndex={-1}>{author || role}</RecordHeading>{author ? <RecordMetadata className="family-conversation-author-role">{role}</RecordMetadata> : null}</div><RecordMetadata className="family-conversation-date"><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}</time></RecordMetadata></header>
        <RecordText className="family-conversation-body">{entry.body}</RecordText>
      </article>;
    })}</DividerList>
    {unread ? <div className="mt-5"><FamilyMessageReceipt threadId={threadId} disabled={reply.pending !== null} onBusyChange={setMarkingRead} /></div> : null}
    {thread.status === "open" ? <div className="family-conversation-reply-section"><MessageReplyEditor state={reply} formId={formId} busy={busy} inDialog /></div> : null}
    <p className="mt-5 text-xs leading-5 text-text-secondary">Reading a message does not confirm understanding or action.</p>
  </Modal>;
}

function FamilyMessageReceipt({ threadId, disabled = false, onBusyChange }: { threadId: string; disabled?: boolean; onBusyChange?(busy: boolean): void }) {
  const { markCareCommunicationRead } = useDemo();
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function markRead() {
    if (saving.current || disabled) return;
    saving.current = true; setPending(true); onBusyChange?.(true); setError("");
    try { await markCareCommunicationRead(threadId); }
    catch { setError("This message could not be marked as read. Please try again."); }
    finally { saving.current = false; setPending(false); onBusyChange?.(false); }
  }
  return <div>{error ? <p role="alert" className="mb-3 text-sm text-error">{error}</p> : null}<Button variant="secondary" disabled={pending || disabled} onClick={() => void markRead()}>{pending ? "Marking as read..." : "Mark as read"}</Button></div>;
}

function NewMessageDialog({ patientId, returnFocusRef, onClose, onCreated }: { patientId: string; returnFocusRef: RefObject<HTMLButtonElement | null>; onClose(): void; onCreated(): void }) {
  const demo = useDemo();
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState("");
  const patient = demo.state.patients.find((item) => item.id === patientId);
  const family = demo.user?.role === "family";
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true; setBusy(true); setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await demo.createCareCommunication(patientId, String(data.get("type")), String(data.get("subject")), String(data.get("body")));
      form.reset(); onCreated();
    } catch (cause) { setError(message(cause)); }
    finally { saving.current = false; setBusy(false); }
  }
  return <Modal title="New message" context={patient?.givenName} description={family ? "Your family and any connected care team can read this message in this child's record. It stays inside Threadline; no email or text notification is sent." : undefined} closeLabel="Close new message" initialFocusSelector='[name="subject"]' returnFocusRef={returnFocusRef} busy={busy} onClose={onClose}>
    <ModalActions busy={busy}><Button form={formId} type="submit" disabled={busy}><Send className="size-4" aria-hidden="true" />{busy ? family ? "Saving message..." : "Recording..." : family ? "Save message" : "Record message"}</Button></ModalActions>
    <FormIntro />
    <form id={formId} onSubmit={create} className="mt-5"><fieldset disabled={busy} className="space-y-5">
      <FormField label="Purpose"><Select name="type"><option value="information_request">Information request</option><option value="observation_clarification">Observation clarification</option><option value="care_coordination">Care coordination</option><option value="administrative">Administrative</option></Select></FormField>
      <FormField label="Subject" required><Input name="subject" maxLength={160} required /></FormField>
      <FormField label="Message" required><Textarea name="body" required maxLength={2000} /></FormField>
    </fieldset></form>
    <FeedbackNotice tone="error">{error}</FeedbackNotice>
  </Modal>;
}

export function ResourceLibrary({ patientId, appearance = "divider", showHeader = true }: { patientId: string; appearance?: "card" | "divider" | "page"; showHeader?: boolean }) {
  const divider = appearance !== "card";
  const demo = useDemo();
  const { notice, kind: noticeKind, setNotice, setError } = useFeedback();
  const family = demo.user?.role === "family";
  const shares = demo.state.resourceShares.filter((item) => item.patientId === patientId && item.status === "shared");
  const resources = family ? demo.state.clinicalResources.filter((resource) => shares.some((share) => share.resourceId === resource.id)) : demo.state.clinicalResources;
  return <Section className={divider ? "border-0" : undefined}>
    {showHeader ? <SectionHeader variant={appearance === "page" ? "page" : divider ? "divided" : "section"} heading="Resources" description="Governed links to authoritative general information." icon={<BookOpen />} /> : null}
    <SectionContent variant={divider ? "divided" : "section"}>
      <FeedbackNotice tone="info" className="mt-0">Resources are general information, not advice or a patient-specific recommendation. Content is provisional while clinical review remains open.</FeedbackNotice>
      <FeedbackNotice tone={noticeKind}>{notice}</FeedbackNotice>
      {resources.length ? <DividerList className={family ? "mt-5 border-t border-divider" : "mt-5 border-y border-divider"}>{resources.map((resource) => {
        const share = shares.find((item) => item.resourceId === resource.id);
        return <RecordRow key={resource.id} title={resource.title} description={resource.description}
          badge={<><Badge tone={resource.reviewStatus === "reviewed" ? "success" : resource.reviewStatus === "in_review" ? "warning" : "neutral"}>Content review: {resource.reviewStatus.replaceAll("_", " ")}</Badge>{share ? <Badge tone="success">{share.completedAt ? "Reviewed by family" : "Shared with family"}</Badge> : null}</>}
          metadata={<><span>Source: {resource.authoritativeSource}</span><span aria-hidden="true">·</span><span>Version {resource.version}</span><span aria-hidden="true">·</span><span className="first-letter:uppercase">{resource.sharingPermission.replaceAll("_", " ")}</span></>}
          actions={<>
            <ButtonLink href={resource.authoritativeUrl} target="_blank" rel="noreferrer">Open authoritative source <ExternalLink className="size-4" aria-hidden="true" /></ButtonLink>
            {family && share && !share.completedAt ? <Button variant="secondary" onClick={() => void demo.completeClinicalResourceShare(share.id).then(() => setNotice(`${resource.title} recorded as reviewed.`)).catch((error) => setError(message(error)))}>Mark as reviewed</Button> : null}
            {demo.user?.role === "clinician" && !share ? <Button variant="secondary" onClick={() => void demo.shareClinicalResource(patientId, resource.id).then(() => setNotice(`${resource.title} shared with linked family.`)).catch((error) => setError(message(error)))}>Share with family</Button> : null}
            {demo.user?.role === "clinician" && share ? <Button variant="ghost" onClick={() => void demo.withdrawClinicalResource(patientId, resource.id).then(() => setNotice(`${resource.title} withdrawn from family access.`)).catch((error) => setError(message(error)))}>Withdraw</Button> : null}
          </>}>
          <InlineDisclosure label="Details" accessibleLabel={`Applicability and controls for ${resource.title}`} className="mt-3"><RecordText className="mt-2 max-w-prose">{resource.applicability}</RecordText>{share?.note ? <RecordText className="mt-2 max-w-prose">Clinician note: {share.note}</RecordText> : null}</InlineDisclosure>
          {share?.completedAt ? <p className="mt-3 text-sm text-success">Family recorded this resource as reviewed on {displayDate(share.completedAt)}.</p> : null}
        </RecordRow>;
      })}</DividerList> : <EmptyState className="mt-5 border-t-0" icon={BookOpen} title={family ? "No resources shared yet" : "No resources available"} description={family ? "Resources shared by your care team will appear here. You can ask about a resource in Messages." : "Resources will appear here when they are available in the library. You can then share them with this family."} />}
      <EvidenceInfo explanationKeys={["uc-05-parent-and-teacher-comparisons", "uc-12-personalised-goals"]} label="Why information stays source-linked" />
    </SectionContent>
  </Section>;
}

function message(error: unknown) { return error instanceof Error ? error.message : "The action could not be completed."; }
