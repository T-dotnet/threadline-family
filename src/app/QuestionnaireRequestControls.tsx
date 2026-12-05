import { FeedbackNotice } from "../ui/save-feedback";
import { Bell, CalendarPlus, Copy, Link2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { isOpenRequest } from "../domain/collection";
import type { MeasurementRequest } from "../domain/model";
import { Button } from "../ui/button";
import { Input, Select, Checkbox } from "../ui/input";
import { FormField, FormIntro } from "../ui/form";
import { Modal, ModalActions } from "../ui/modal";
import { ActionMenu } from "../ui/action-menu";
import { cn } from "../ui/utils";
import { beforeAppNavigation } from "./app-navigation";
import { useDemo } from "./use-demo";

export function QuestionnaireRequestControls({ request, onBusyChange, onSaved, embedded = false, compact = false, className }: {
  request: MeasurementRequest;
  onBusyChange?(busy: boolean): void;
  onSaved?(): void;
  embedded?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const demo = useDemo();
  const invitationFormId = useId();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const busyCallback = useRef(onBusyChange);
  busyCallback.current = onBusyChange;
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null);
  const [teacherLink, setTeacherLink] = useState<string | null>(null);
  const [childLink, setChildLink] = useState<string | null>(null);
  const [teacherEmail, setTeacherEmail] = useState("");
  const [teacherLabel, setTeacherLabel] = useState("");
  const [sendTeacherEmail, setSendTeacherEmail] = useState(true);
  const [teacherConsentConfirmed, setTeacherConsentConfirmed] = useState(false);
  const [childGradeBand, setChildGradeBand] = useState("");
  const [childNormGender, setChildNormGender] = useState("");
  const [guardianConsentReference, setGuardianConsentReference] = useState("");
  const [invitation, setInvitation] = useState<"teacher" | "child" | null>(null);
  const canManage = demo.user?.role === "clinician" && isOpenRequest(request);
  const canInvite = canManage && request.status !== "draft";
  const hasInvitationAction = canInvite && (request.respondent === "teacher" || request.respondent === "child");
  useEffect(() => {
    const navigating = (event: Event) => { if (busyRef.current) event.preventDefault(); };
    const leaving = (event: BeforeUnloadEvent) => { if (busyRef.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener(beforeAppNavigation, navigating);
    window.addEventListener("beforeunload", leaving);
    return () => {
      window.removeEventListener(beforeAppNavigation, navigating);
      window.removeEventListener("beforeunload", leaving);
      if (busyRef.current) busyCallback.current?.(false);
    };
  }, []);

  function saving(value: boolean) { busyRef.current = value; setBusy(value); busyCallback.current?.(value); }
  async function run(operation: () => Promise<unknown>, success: string) {
    if (busyRef.current || !canManage) return;
    saving(true); setNotice(null);
    let acknowledged = false;
    try { await operation(); setNotice({ text: success, failed: false }); acknowledged = true; }
    catch (error) { setNotice({ text: `We could not confirm the request action. ${message(error)}`, failed: true }); }
    finally { saving(false); }
    if (acknowledged) onSaved?.();
  }
  async function extendRequest() {
    const due = new Date(); due.setDate(due.getDate() + 7);
    await run(() => demo.rescheduleMeasurementRequest(request.id, due.toISOString().slice(0, 10), "Clinician extended the due date"), "Request due date extended by seven days.");
  }
  function remind() { void run(() => demo.queueSyntheticReminder(request.id, request.status === "overdue" ? "overdue" : "upcoming"), "Synthetic reminder recorded in the audit trail."); }
  function cancelRequest() { void run(() => demo.cancelMeasurementRequest(request.id, "Clinician cancelled the request"), "Measurement request cancelled."); }
  async function createTeacherLink() {
    if (!canInvite) return;
    await run(async () => {
      const expiry = new Date(); expiry.setDate(expiry.getDate() + 7);
      const token = await demo.createCollectionInvitation(request.id, expiry.toISOString(), teacherEmail, teacherLabel, sendTeacherEmail, sendTeacherEmail && teacherConsentConfirmed);
      setTeacherLink(`${window.location.origin}/?invite=${encodeURIComponent(token)}`);
      closeInvitation();
    }, sendTeacherEmail ? "The scoped teacher invitation was queued for delivery. The link expires in seven days and can be used once." : "A scoped teacher link was created. It expires in seven days and can be used once.");
  }
  async function createChildLink() {
    if (!canInvite) return;
    await run(async () => {
      if (!childGradeBand || !childNormGender || !guardianConsentReference.trim()) throw new Error("Confirm the norm reference and guardian consent record before creating the youth link.");
      const expiry = new Date(); expiry.setDate(expiry.getDate() + 7);
      const token = await demo.createChildCollectionInvitation(request.id, expiry.toISOString(), { gradeBand: childGradeBand, normGender: childNormGender }, guardianConsentReference.trim());
      setChildLink(`${window.location.origin}/?invite=${encodeURIComponent(token)}`);
      closeInvitation();
    }, "A one-use youth participation link was created. It expires in seven days and remains scoped to this questionnaire.");
  }
  async function copyLink(link: string) {
    try { await navigator.clipboard.writeText(link); setNotice({ text: "Link copied.", failed: false }); }
    catch { setNotice({ text: "The link could not be copied. Select the link and copy it manually.", failed: true }); }
  }

  function closeInvitation() {
    setInvitation(null);
    setTeacherEmail(""); setTeacherLabel(""); setSendTeacherEmail(true); setTeacherConsentConfirmed(false);
    setChildGradeBand(""); setChildNormGender(""); setGuardianConsentReference("");
  }

  if (demo.user?.role !== "clinician" || (!canManage && !notice && !invitation)) return null;
  return <div className={cn(embedded ? "mt-3" : "mt-4 border-t border-divider pt-3", className)}>
    {canManage ? <fieldset disabled={busy} className="min-w-0">
      <div className={cn("flex flex-wrap items-center gap-2", compact && "justify-end")}>
        {!compact || !hasInvitationAction ? <Button variant="secondary" className="gap-1.5 px-3" disabled={busy} onClick={remind}><Bell className="size-4" aria-hidden="true" />Reminder</Button> : null}
        {!compact ? <><Button variant="ghost" className="gap-1.5 px-3 text-text-secondary hover:text-heading" disabled={busy} onClick={() => void extendRequest()}><CalendarPlus className="size-4" aria-hidden="true" />Extend</Button>
        <Button variant="ghost" className="gap-1.5 px-3 text-text-secondary hover:bg-error-light hover:text-error" disabled={busy} onClick={cancelRequest}><X className="size-4" aria-hidden="true" />Cancel</Button></> : null}
        {canInvite && request.respondent === "teacher" ? <Button variant="secondary" className="gap-1.5 px-3" disabled={busy} onClick={() => { setNotice(null); setInvitation("teacher"); }}><Link2 className="size-4" aria-hidden="true" />Invite a teacher</Button> : null}
        {canInvite && request.respondent === "child" ? <Button variant="secondary" className="gap-1.5 px-3" disabled={busy} onClick={() => { setNotice(null); setInvitation("child"); }}><Link2 className="size-4" aria-hidden="true" />Create youth participation link</Button> : null}
        {compact ? <ActionMenu label="More actions" variant="ghost" disabled={busy} actions={[...(hasInvitationAction ? [{ label: "Reminder", onSelect: remind }] : []), { label: "Extend due date", onSelect: () => void extendRequest() }, { label: "Cancel request", onSelect: cancelRequest, destructive: true }]} /> : null}
      </div>
    </fieldset> : null}
    {invitation === "teacher" ? <Modal title="Invite a teacher" context={demo.state.patients.find((item) => item.id === request.patientId)?.givenName} description={request.displayName} onClose={closeInvitation} onNavigateAway={closeInvitation} busy={busy}>
      <FormIntro className="mb-5" /><form id={`${invitationFormId}-teacher`} onSubmit={(event) => { event.preventDefault(); void createTeacherLink(); }}><fieldset disabled={busy || !canInvite} className="min-w-0">
        <div className="space-y-5">
          <FormField label="Teacher label" required><Input required className="mt-2" value={teacherLabel} onChange={(event) => setTeacherLabel(event.target.value)} placeholder="For example, Ms Lee" /></FormField>
          <FormField label="Teacher email" required><Input required className="mt-2" type="email" value={teacherEmail} onChange={(event) => setTeacherEmail(event.target.value)} /></FormField>
          <p className="text-xs text-text-secondary sm:col-span-2">The email is used only for this patient-scoped invitation. The cryptographic teacher identity keeps repeat ratings separate without creating a teacher account.</p>
          <label className="flex items-start gap-3 text-sm text-text-secondary sm:col-span-2"><Checkbox className="mt-1 size-4 accent-primary"  checked={sendTeacherEmail} onChange={(event) => { setSendTeacherEmail(event.target.checked); if (!event.target.checked) setTeacherConsentConfirmed(false); }} /><span>Send the secure invitation by email. You can leave this off and copy the link manually.</span></label>
          {sendTeacherEmail ? <label className="flex items-start gap-3 text-sm text-text-secondary sm:col-span-2"><Checkbox className="mt-1 size-4 accent-primary"  checked={teacherConsentConfirmed} onChange={(event) => setTeacherConsentConfirmed(event.target.checked)} required /><span>I confirm this teacher agreed to receive the questionnaire invitation at this address.</span></label> : null}
          <ModalActions busy={busy}><Button form={`${invitationFormId}-teacher`} disabled={busy || !canInvite || !teacherEmail || !teacherLabel || (sendTeacherEmail && !teacherConsentConfirmed)} type="submit"><Link2 className="size-4" aria-hidden="true" />{sendTeacherEmail ? "Send teacher invitation" : "Create scoped link"}</Button></ModalActions>
        </div>
      </fieldset></form>
      {!canInvite ? <p role="alert" className="mt-4 text-sm text-warning">This request is no longer available for invitations. Close this window to return to the request.</p> : null}
      {notice?.failed ? <FeedbackNotice tone="error">{notice.text}</FeedbackNotice> : null}
    </Modal> : null}
    {invitation === "child" ? <Modal title="Create youth participation link" context={demo.state.patients.find((item) => item.id === request.patientId)?.givenName} description={request.displayName} onClose={closeInvitation} onNavigateAway={closeInvitation} busy={busy}>
      <FormIntro className="mb-5" /><form id={`${invitationFormId}-child`} onSubmit={(event) => { event.preventDefault(); void createChildLink(); }}><fieldset disabled={busy || !canInvite} className="min-w-0">
        <div className="space-y-5">
          <FormField label="US grade reference band" required><Select required className="mt-2" value={childGradeBand} onChange={(event) => setChildGradeBand(event.target.value)}><option value="">Choose a grade band</option>{["3-4", "5-6", "7-8", "9-10", "11-12"].map((value) => <option key={value} value={value}>Grades {value}</option>)}</Select></FormField>
          <FormField label="Published norm reference group" required><Select required className="mt-2" value={childNormGender} onChange={(event) => setChildNormGender(event.target.value)}><option value="">Choose a reference group</option><option value="boys">Boys</option><option value="girls">Girls</option></Select></FormField>
          <FormField label="Guardian consent record reference" required><Input required className="mt-2" value={guardianConsentReference} onChange={(event) => setGuardianConsentReference(event.target.value)} placeholder="Recorded consent event or evaluation reference" /></FormField>
          <p className="text-xs text-text-secondary sm:col-span-2">The link is one-use and patient-scoped. The young person must actively assent and acknowledge who will receive their answers before starting.</p>
          <ModalActions busy={busy}><Button form={`${invitationFormId}-child`} disabled={busy || !canInvite || !childGradeBand || !childNormGender || !guardianConsentReference.trim()} type="submit"><Link2 className="size-4" aria-hidden="true" />Create youth link</Button></ModalActions>
        </div>
      </fieldset></form>
      {!canInvite ? <p role="alert" className="mt-4 text-sm text-warning">This request is no longer available for invitations. Close this window to return to the request.</p> : null}
      {notice?.failed ? <FeedbackNotice tone="error">{notice.text}</FeedbackNotice> : null}
    </Modal> : null}
    {teacherLink ? <ScopedLink label="Scoped teacher link" link={teacherLink} onCopy={() => void copyLink(teacherLink)} /> : null}
    {childLink ? <ScopedLink label="Scoped youth participation link" link={childLink} onCopy={() => void copyLink(childLink)} /> : null}
    {notice && !invitation ? <FeedbackNotice tone={notice.failed ? "error" : "success"}>{notice.text}</FeedbackNotice> : null}
  </div>;
}

function ScopedLink({ label, link, onCopy }: { label: string; link: string; onCopy(): void }) {
  return <div className="mt-4 rounded-xl bg-primary-light p-4"><p className="text-sm font-semibold text-heading">{label}</p><p className="mt-2 break-all text-sm text-text-secondary">{link}</p><Button className="mt-3" variant="secondary" onClick={onCopy}><Copy className="size-4" aria-hidden="true" />Copy link</Button></div>;
}
function message(error: unknown) { return error instanceof Error ? error.message : "The operation could not be completed."; }
