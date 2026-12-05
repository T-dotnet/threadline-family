import { Disclosure } from "../ui/disclosure";
import { FeedbackNotice, useFeedback } from "../ui/save-feedback";
import { CircleAlert, Link2, RefreshCw, ShieldCheck, Unplug } from "lucide-react";
import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Badge, type BadgeTone } from "../ui/badge";
import { Button } from "../ui/button";
import { DividerList, EmptyState, Section, SectionContent, SectionHeader } from "../ui/section";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { RecordHeading, RecordMetadata, RecordText } from "../ui/record-timeline";
import { RecordRow } from "../ui/record-row";
import { Input, Select, Checkbox } from "../ui/input";
import { Modal, ModalActions } from "../ui/modal";
import { FormField } from "../ui/form";
import { useDemo } from "./use-demo";
import { productDisplayName, threadActivitySentence, threadContributions, threadSummary } from "../domain/thread-experience";
import { ThreadLine } from "../ui/thread-line";
import { ThreadAttribution } from "./ThreadExperience";

const productName = productDisplayName;
function statusTone(status: string): BadgeTone { return status === "active" ? "success" : status === "suspended_failure" ? "error" : status === "suspended_identity" ? "warning" : "neutral"; }

export function ConnectedProductsPanel({ patientId: workspacePatientId, appearance = "divider", showHeader = true }: { patientId?: string; appearance?: "card" | "divider" | "page"; showHeader?: boolean } = {}) {
  const divider = appearance !== "card";
  const connectId = useId();
  const connectSummary = useRef<HTMLElement>(null);
  const [connectionFormOpen, setConnectionFormOpen] = useState(false);
  const { state, user, localPreview, createThreadConnectionRequest, disconnectThreadConnection, syncThreadConnection, previewThreadInvitation, establishThreadInvitation } = useDemo();
  const [selectedPatientId, setSelectedPatientId] = useState(workspacePatientId ?? state.patients[0]?.id ?? "");
  const patientId = workspacePatientId ?? selectedPatientId;
  const [sourceSystem, setSourceSystem] = useState<"snap5" | "navigator">("snap5");
  const [requestCode, setRequestCode] = useState<string | null>(null);
  const [disconnectReason, setDisconnectReason] = useState<Record<string, string>>({});
  const { notice, kind: noticeKind, setNotice, setError } = useFeedback();
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [invitationToken, setInvitationToken] = useState("");
  const [invitationPreview, setInvitationPreview] = useState<Record<string, any> | null>(null);
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const disconnectBusy = useRef(false);
  const [disconnectError, setDisconnectError] = useState("");
  const [pendingDisconnect, setPendingDisconnect] = useState<{ connectionId: string; product: string; reason: string } | null>(null);
  const connections = useMemo(
    () => state.productConnections.filter((connection) => connection.patientId === patientId),
    [state.productConnections, patientId],
  );
  const activity = useMemo(() => state.threadActivity.filter((entry) => connections.some((connection) => connection.id === entry.connectionId)).slice(0, 12), [state.threadActivity, connections]);
  const received = useMemo(() => state.receivedThreadItems.filter((entry) => connections.some((connection) => connection.id === entry.connectionId)), [state.receivedThreadItems, connections]);
  const selectedPatient = state.patients.find((patient) => patient.id === patientId);
  const contributions = useMemo(() => patientId ? threadContributions(state, patientId) : [], [state, patientId]);

  async function createRequest(event: FormEvent) {
    event.preventDefault(); setNotice(null); setRequestCode(null);
    try {
      const result = await createThreadConnectionRequest(patientId, sourceSystem, ["measurement", "perspective", "document"]);
      setRequestCode(result.requestCode);
      setNotice(`Connection request created for ${productName(sourceSystem)}. It expires after seven days and grants no access until the family approves sharing in the source product.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create the connection request."); }
  }

  function requestDisconnect(connectionId: string, product: string) {
    const reason = disconnectReason[connectionId]?.trim();
    if (!reason) { setError("Enter a reason before disconnecting."); return; }
    setDisconnectError(""); setPendingDisconnect({ connectionId, product, reason });
  }

  async function confirmDisconnect() {
    if (!pendingDisconnect || disconnectBusy.current) return;
    disconnectBusy.current = true; setDisconnecting(true); setDisconnectError("");
    try { await disconnectThreadConnection(pendingDisconnect.connectionId, pendingDisconnect.reason); setNotice("Disconnected. Nothing new will be shared. Previously shared information stays in Threadline and remains source-attributed."); setPendingDisconnect(null); }
    catch (cause) { setDisconnectError(cause instanceof Error ? cause.message : "Unable to disconnect the product. Try again."); }
    finally { disconnectBusy.current = false; setDisconnecting(false); }
  }

  async function sync(connectionId: string) {
    setSyncingId(connectionId); setNotice(null);
    try {
      const result = await syncThreadConnection(connectionId);
      setNotice(result.failed > 0 ? "Sync completed with an item requiring attention." : result.committed > 0 ? `${result.committed} item${result.committed === 1 ? "" : "s"} added to the Thread.` : "The Thread is up to date.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to synchronise the connection."); }
    finally { setSyncingId(null); }
  }

  async function previewInvitation() {
    setNotice(null); setInvitationPreview(null); setIdentityConfirmed(false);
    try { setInvitationPreview(await previewThreadInvitation(sourceSystem, invitationToken)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to preview the invitation."); }
  }

  async function connectInvitation() {
    if (!identityConfirmed || !invitationPreview) { setError("Confirm that you selected the same child before connecting."); return; }
    setConnecting(true); setNotice(null);
    try {
      const pending = state.threadConnectionRequests.find((request) => request.patientId === patientId && request.sourceSystem === sourceSystem && request.status === "issued");
      await establishThreadInvitation({ patientId, sourceSystem, invitationToken, connectionRequestId: pending?.id ?? null, identityOutcome: "consistent" });
      setInvitationToken(""); setInvitationPreview(null); setIdentityConfirmed(false); setNotice(`${productName(sourceSystem)} is connected. The first authorised sync has been requested.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to establish the connection."); }
    finally { setConnecting(false); }
  }

  if (localPreview) return <Section><SectionHeader heading="Connected products" description="Connect products through your online Threadline account." /><SectionContent><p className="max-w-prose text-sm leading-6 text-text-secondary">This local checkpoint does not connect to SNAP-5 or Navigator. Invitation verification, syncing and changes to online sharing require the connected service. Your existing local records remain available.</p>{connections.map(connection => <RecordRow key={connection.id} title={productName(connection.sourceSystem)} metadata={`Saved connection: ${connection.status.replaceAll("_", " ")}`} />)}</SectionContent></Section>;

  return <Section id="your-thread" className={divider ? "border-0" : undefined}>
    {showHeader ? <SectionHeader variant={appearance === "page" ? "page" : divider ? "divided" : "section"} heading="Connected products" description="Connect once. Share automatically. Stay in control." icon={<Link2 />} /> : null}
    <SectionContent variant={!showHeader ? "flush" : divider ? "divided" : "section"}>
      <p className="max-w-prose text-sm leading-6 text-text-secondary">Connected products remain independent. Threadline sees only information that is currently authorised for this child. Connecting never unlocks paid features and does not confirm information clinically.</p>
      <FeedbackNotice tone={noticeKind}>{notice}</FeedbackNotice>
      <DividerList className="mt-5 border-t border-divider">
        {connections.map((connection) => {
          const patient = state.patients.find((candidate) => candidate.id === connection.patientId);
          const delayed = connection.lastSuccessfulSyncAt && Date.now() - new Date(connection.lastSuccessfulSyncAt).getTime() > 24 * 60 * 60 * 1000;
          return <article key={connection.id} className="py-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><RecordHeading>{productName(connection.sourceSystem)}</RecordHeading><RecordMetadata className="mt-1.5"><span>{patient?.givenName}</span><span aria-hidden="true">·</span><span>{connection.sourceSystem === "snap5" ? "Screening to Threadline" : "Evidence to Threadline"}</span></RecordMetadata></div><Badge className="capitalize" tone={statusTone(connection.status)}>{connection.status.replaceAll("_", " ")}</Badge></div>
            <LabelValueList collapse={false} className="mt-4">
              <LabelValue label="Direction">From {productName(connection.sourceSystem)}</LabelValue>
              <LabelValue label="What">{connection.selectionMode === "all_eligible" ? "Everything authorised" : "Selected information"}</LabelValue>
              <LabelValue label="How">{connection.syncMode === "automatic" ? "Share automatically" : "Ask each time"}</LabelValue>
              <LabelValue label="Received">{connection.currentItemCount} current item{connection.currentItemCount === 1 ? "" : "s"}</LabelValue>
            </LabelValueList>
            <p className="mt-3 text-xs text-text-secondary">Last sync: {connection.lastSuccessfulSyncAt ? new Date(connection.lastSuccessfulSyncAt).toLocaleString("en-AU") : "not yet synced"}. Change what is shared or approve waiting items in {productName(connection.sourceSystem)}.</p>
            {delayed || connection.deadLetterCount > 0 ? <div className="mt-3 flex items-start gap-2 rounded-lg bg-warning-light p-3 text-sm text-warning"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>{connection.deadLetterCount > 0 ? `${connection.deadLetterCount} transfer${connection.deadLetterCount === 1 ? "" : "s"} need attention.` : `${productName(connection.sourceSystem)} hasn't synced since ${new Date(connection.lastSuccessfulSyncAt!).toLocaleDateString("en-AU")}. Authorised information will come through once it reconnects.`}</span></div> : null}
            {connection.status === "active" ? <div className="mt-4"><Button variant="secondary" disabled={syncingId === connection.id} onClick={() => void sync(connection.id)}><RefreshCw className={`h-4 w-4 ${syncingId === connection.id ? "animate-spin" : ""}`} />{syncingId === connection.id ? "Syncing" : "Sync now"}</Button></div> : null}
            {connection.status !== "disconnected" ? <Disclosure className="mt-4"><summary>Manage connection</summary><div className="mt-3"><p className="mb-3 text-sm text-text-secondary">Sharing less in the source product takes effect straight away. Sharing more requires family confirmation there.</p><div className="flex flex-col gap-2 sm:flex-row"><Input aria-label={`Reason for disconnecting ${productName(connection.sourceSystem)}`} placeholder="Reason for disconnecting" value={disconnectReason[connection.id] ?? ""} onChange={(event) => setDisconnectReason((current) => ({ ...current, [connection.id]: event.target.value }))} /><Button variant="secondary" onClick={() => requestDisconnect(connection.id, productName(connection.sourceSystem))}><Unplug className="h-4 w-4" />Disconnect</Button></div></div></Disclosure> : null}
          </article>;
        })}
        {connections.length === 0 ? <EmptyState className="border-t-0" icon={Link2} title="No connected products" description="Connect a product using its invitation code to review the record and sharing scope before confirming. You can also continue recording information in Threadline." action={<Button aria-expanded={connectionFormOpen} aria-controls={connectId} onClick={() => { setConnectionFormOpen(true); connectSummary.current?.focus(); }}><Link2 className="size-4" aria-hidden="true" />Connect first product</Button>} /> : null}
      </DividerList>

      <DividerList className="border-y border-divider">

      <Disclosure id={connectId} open={connectionFormOpen} onToggle={(event) => setConnectionFormOpen(event.currentTarget.open)} className="border-t-0 py-4">
        <summary ref={connectSummary}>{connections.length ? "Connect another product" : "Connect a product"}</summary>
        <p className="mt-3 text-sm font-semibold text-heading">Connect once. Share automatically. Stay in control.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <FormField className="text-sm font-semibold" label="Child" required><Select className="mt-2" value={patientId} disabled={Boolean(workspacePatientId)} onChange={(event) => { setSelectedPatientId(event.target.value); setInvitationPreview(null); setIdentityConfirmed(false); }} required>{state.patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.givenName}</option>)}</Select></FormField>
          <FormField className="text-sm font-semibold" label="Product"><Select className="mt-2" value={sourceSystem} onChange={(event) => { setSourceSystem(event.target.value as "snap5" | "navigator"); setInvitationPreview(null); setIdentityConfirmed(false); }}><option value="snap5">SNAP-5</option><option value="navigator">Threadline Navigator</option></Select></FormField>
        </div>
        <div className={divider ? "mt-4 border-t border-divider pt-4" : "mt-4 rounded-xl bg-workspace-bg p-4"}>
          <p className="text-sm font-semibold text-heading">Already started a Thread? Connect it.</p>
          <Input className="mt-2" aria-label="Single-use invitation code" autoComplete="off" value={invitationToken} onChange={(event) => { setInvitationToken(event.target.value.trim()); setInvitationPreview(null); setIdentityConfirmed(false); }} placeholder="Paste the code from the connected product" />
          <Button className="mt-3" variant="secondary" disabled={invitationToken.length !== 43} onClick={() => void previewInvitation()}>Preview invitation</Button>
          {invitationPreview ? <Section className="mt-4 py-4">
            <p className="text-xs font-semibold uppercase tracking-label text-primary">Which record is this?</p>
            <h3 className="mt-2 font-serif text-2xl text-heading">{productName(sourceSystem)} wants to connect</h3>
            <p className="mt-2 text-sm text-text-secondary">For {invitationPreview.invitation?.subjectProfile?.firstName || "a child"}{invitationPreview.invitation?.subjectProfile?.birthYear ? `, born in ${invitationPreview.invitation.subjectProfile.birthYear}` : ""}. Choose the matching Threadline record yourself.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2"><Section className="py-3"><p className="text-xs font-semibold text-text-secondary">What will arrive</p><p className="mt-1 text-sm font-semibold text-heading">Only information authorised in {productName(sourceSystem)}</p></Section><Section className="py-3"><p className="text-xs font-semibold text-text-secondary">How new information arrives</p><p className="mt-1 text-sm font-semibold text-heading">According to the family's source-product choice</p></Section></div>
            <p className="mt-3 text-xs text-text-secondary">Never shared: drafts, private notes, and information outside the approved scope. The link works once and expires in 7 days.</p>
            <label className="mt-4 flex min-h-11 items-start gap-2 text-sm"><Checkbox className="mt-1"  checked={identityConfirmed} onChange={(event) => setIdentityConfirmed(event.target.checked)} /><span>I selected the same child in Threadline and confirm the connection.</span></label>
            <div className="mt-3 flex flex-wrap gap-2"><Button disabled={!identityConfirmed || connecting} onClick={() => void connectInvitation()}>{connecting ? "Connecting" : "Connect products"}</Button><Button variant="ghost" onClick={() => { setInvitationPreview(null); setIdentityConfirmed(false); setError(`These details don't match, so we can't connect. Check ${selectedPatient?.givenName ?? "the child's"} date of birth in both products. Once it is corrected, ask for a new link.`); }}>These details don't match</Button></div>
          </Section> : null}
        </div>
        <form className="mt-4" onSubmit={createRequest}><p className="text-sm font-semibold text-heading">Or ask the family to connect</p><p className="mt-1 text-xs text-text-secondary">Your request does not share anything by itself. The family chooses what Threadline receives.</p><Button className="mt-3" type="submit" variant="secondary" disabled={!patientId}><Link2 className="h-4 w-4" />Create connection request</Button></form>
        {requestCode ? <div className={divider ? "mt-4 border-t border-divider pt-4" : "mt-4 rounded-xl bg-workspace-bg p-4"}><p className="text-sm font-semibold text-heading">Single-use request code</p><p className="mt-2 break-all font-mono text-sm">{requestCode}</p><p className="mt-2 text-xs text-text-secondary">Use this code in {productName(sourceSystem)}. It is shown only now, is not stored in readable form, and expires after seven days.</p></div> : null}
      </Disclosure>

      <Disclosure className="border-t-0 py-4"><summary>Information shared with Threadline</summary><div className="mt-4 space-y-3">{received.map((entry) => <div key={entry.id} className="border-b border-divider pb-3 last:border-0"><div className="flex items-start justify-between gap-3"><p className="text-sm font-semibold text-heading">{entry.instrumentKey ?? entry.category.replaceAll("_", " ")}</p><Badge tone={entry.currentStatus === "current" ? "success" : entry.currentStatus === "quarantined" ? "warning" : "neutral"}>{entry.currentStatus.replaceAll("_", " ")}</Badge></div><ThreadAttribution item={entry} audience={user?.role === "family" ? "family" : "clinician"} />{entry.currentStatus === "withdrawn" ? <p className="mt-2 text-xs text-warning">Withdrawn by the source and retained as auditable history.</p> : null}{entry.derivativeReviewRequired ? <p className="mt-2 text-xs font-semibold text-warning">A correction requires clinician review.</p> : null}</div>)}{received.length === 0 ? <EmptyState compact className="border-t-0" title="No connected information yet" description="Information received through an authorised connection will appear here with its source and sharing scope." /> : null}</div></Disclosure>

      <Disclosure className="border-t-0 py-4"><summary>Thread activity</summary><div className="mt-4 space-y-4"><div><ThreadLine contributions={contributions} size="strip" /><RecordText className="mt-2">{selectedPatient ? `${selectedPatient.givenName}: ${threadSummary(contributions)}` : "Begin your Thread anywhere."}</RecordText></div>{activity.map((entry) => { const connection = connections.find((item) => item.id === entry.connectionId); return <div key={entry.id} className="flex gap-3 text-sm"><RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div><p className="font-semibold text-heading">{threadActivitySentence(entry, connection?.sourceSystem)}</p><p className="text-xs text-text-secondary">{new Date(entry.occurredAt).toLocaleString("en-AU")}</p></div></div>; })}{activity.length === 0 ? <p className="text-sm text-text-secondary">Connection activity will appear here without clinical content.</p> : null}</div></Disclosure>
      </DividerList>

      <div className="mt-5 flex items-start gap-2 rounded-xl bg-success-light p-3 text-sm text-success"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /><span>Synthetic data only. New connected evidence remains family-provided history or awaits clinician review.</span></div>
      {user?.role === "clinician" ? <p className="mt-3 text-xs text-text-secondary">Administrative account approval is not professional registration verification. Imported information is never automatically accepted as a clinical finding or treatment baseline.</p> : null}
      {pendingDisconnect ? <Modal title={`Disconnect ${pendingDisconnect.product} and Threadline?`} context={selectedPatient?.givenName} closeLabel="Close confirmation" busy={disconnecting} dirty={false} onClose={() => setPendingDisconnect(null)}>
        <div className="space-y-5"><p className="max-w-prose text-sm leading-6 text-text-secondary">Future sharing stops straight away. What was already shared stays where it is, marked as connection ended and retaining its source.</p>
          {disconnectError ? <p role="alert" className="rounded-xl bg-error-light p-4 text-sm text-error">{disconnectError}</p> : null}
          <ModalActions busy={disconnecting} cancelLabel="Keep connected"><Button variant="danger" disabled={disconnecting} onClick={() => void confirmDisconnect()}>{disconnecting ? "Disconnecting..." : "Disconnect"}</Button></ModalActions>
        </div>
      </Modal> : null}
    </SectionContent>
  </Section>;
}
