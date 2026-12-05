import { FormField } from "../ui/form";
import { Disclosure } from "../ui/disclosure";
import { ArrowRight, Building2, CircleHelp, ClipboardList, Database, Info, KeyRound, MessageCircle } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useDemo } from "./use-demo";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, Section, SectionContent, SectionHeader, SectionHeading } from "../ui/section";
import { Input, Select, Textarea } from "../ui/input";
import { locationHref } from "./app-navigation";
import { familyLocation } from "./family-navigation";
import { FamilySurface } from "../ui/family/surface";

export function AccountOperationsPanel({ onNotice, onError = onNotice, section, supportPatientId }: { onNotice(message: string): void; onError?(message: string): void; section?: "practice" | "security" | "support"; supportPatientId?: string }) {
  const { state, user, localPreview, revokeAppSession, createSupportRequest, requestDataCorrection, recordOperationalEvent, inviteOrganisationMember, respondToOrganisationInvitation, withdrawOrganisationMembership, updateOrganisationConfiguration } = useDemo();
  const [supportSubject, setSupportSubject] = useState("");
  const [supportCategory, setSupportCategory] = useState("technical");
  const [supportPending, setSupportPending] = useState(false);
  const supportSubmitting = useRef(false);
  const supportPrivacyId = useId();
  const [correctionReference, setCorrectionReference] = useState("");
  const [correctionText, setCorrectionText] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const operations = state.platformOperations;
  const ownSessions = operations.sessions.filter((item) => item.userId === user?.id);
  const ownEntitlements = operations.entitlements.filter((item) => item.userId === user?.id || (item.practiceId && (state.practices ?? []).some((practice) => practice.practiceId === item.practiceId)));

  async function submitSupport(event: FormEvent) {
    event.preventDefault();
    if (supportSubmitting.current) return;
    supportSubmitting.current = true;
    setSupportPending(true);
    try {
      await createSupportRequest({ category: supportCategory, urgency: supportCategory === "privacy" || supportCategory === "information_sharing" ? "priority" : "routine", subject: supportSubject, description: "No patient-specific information supplied." });
      await recordOperationalEvent("support.request", "completed", null, { category: supportCategory });
      setSupportSubject(""); onNotice(localPreview ? "Support request saved in this browser. It has not been sent to support." : "Support request recorded. Threadline is not an emergency service and requests are not continuously monitored.");
    } catch (cause) { onError(cause instanceof Error ? cause.message : "Unable to record the support request."); }
    finally { supportSubmitting.current = false; setSupportPending(false); }
  }

  async function submitCorrection(event: FormEvent) {
    event.preventDefault();
    try {
      await requestDataCorrection({ recordType: "account_or_export_record", recordReference: correctionReference, requestedCorrection: correctionText });
      setCorrectionReference(""); setCorrectionText(""); onNotice("Correction request recorded. The original record and audit history remain preserved during review.");
    } catch (cause) { onError(cause instanceof Error ? cause.message : "Unable to record the correction request."); }
  }

  return <>
    {(!section || section === "practice") && user?.role === "clinician" && ((state.practices ?? []).length > 0 || operations.organisationInvitations.length > 0) ? <Section><SectionHeader><div className="flex items-center gap-3"><Building2 className="h-5 w-5 text-primary" /><SectionHeading>Organisation management</SectionHeading></div></SectionHeader><SectionContent>
      <p className="text-sm text-text-secondary">Membership is optional and never grants access to every patient. Patient access always requires an explicit care relationship.</p>
      <div className="mt-4 space-y-3">{(state.practices ?? []).map((practice) => <Disclosure key={practice.id} className="py-4"><summary>{practice.practiceName} <Badge tone="info" className="ml-2">{practice.role}</Badge></summary><div className="mt-4 space-y-3"><p className="text-sm text-text-secondary">Default time zone: {String(practice.configuration?.defaultTimezone ?? "Australia/Sydney")}. Patient access model: explicit relationships only.</p>{practice.role === "owner" && practice.status === "active" ? <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void inviteOrganisationMember(practice.practiceId, inviteEmail, "member").then(() => { setInviteEmail(""); onNotice("Organisation invitation recorded."); }).catch((cause) => onError(cause instanceof Error ? cause.message : "Unable to record invitation.")); }}><FormField className="flex-1 text-sm font-semibold" label="Invite clinician" required><Input className="mt-2" type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required /></FormField><Button className="self-end" type="submit">Invite</Button></form> : null}<div className="flex flex-wrap gap-2">{practice.role === "owner" ? <Button variant="secondary" onClick={() => void updateOrganisationConfiguration(practice.practiceId, { defaultTimezone: "Australia/Sydney", onboardingStatus: "configured", patientAccessModel: "explicit_relationship_only" }).then(() => onNotice("Organisation configuration saved.")).catch((cause) => onError(cause instanceof Error ? cause.message : "Unable to save configuration."))}>Confirm configuration</Button> : null}<Button variant="danger" onClick={() => void withdrawOrganisationMembership(practice.id, "Membership withdrawn by clinician").then(() => onNotice("Membership withdrawn. Patient access relationships were not changed.")).catch((cause) => onError(cause instanceof Error ? cause.message : "Unable to withdraw membership."))}>Withdraw membership</Button></div></div></Disclosure>)}</div>
      {operations.organisationInvitations.filter((item) => item.status === "pending").map((invitation) => <div key={invitation.id} className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-workspace-bg p-4"><div><p className="text-sm font-semibold">Organisation invitation</p><p className="text-xs text-text-secondary">Expires {new Date(invitation.expiresAt).toLocaleDateString("en-AU")}</p></div><div className="flex gap-2"><Button variant="secondary" onClick={() => void respondToOrganisationInvitation(invitation.id, true).then(() => onNotice("Organisation invitation accepted.")).catch((cause) => onError(cause instanceof Error ? cause.message : "Unable to accept invitation."))}>Accept</Button><Button variant="ghost" onClick={() => void respondToOrganisationInvitation(invitation.id, false).then(() => onNotice("Organisation invitation declined.")).catch((cause) => onError(cause instanceof Error ? cause.message : "Unable to decline invitation."))}>Decline</Button></div></div>)}
    </SectionContent></Section> : null}

    {!section || section === "security" ? <Section><SectionHeader><div className="flex items-center gap-3"><KeyRound className="h-5 w-5 text-primary" /><SectionHeading>Sessions and access</SectionHeading></div></SectionHeader><SectionContent>
      <p className="text-sm text-text-secondary">End an application session when a device is no longer trusted. Password recovery and email verification remain available through the established authentication service.</p>
      <div className="mt-4 space-y-3">{ownSessions.map((session) => <Section key={session.sessionId} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{session.deviceLabel}</p><p className="mt-1 text-xs text-text-secondary">Last active {new Date(session.lastSeenAt).toLocaleString("en-AU")}</p></div>{session.revokedAt ? <Badge tone="neutral">Ended</Badge> : <Button className="w-full sm:w-auto" variant="danger" onClick={() => void revokeAppSession(session.sessionId, "Ended by account holder").then(() => onNotice("Application session ended.")).catch((cause) => onError(cause instanceof Error ? cause.message : "Unable to end the session."))}>End session</Button>}</Section>)}{ownSessions.length === 0 ? <EmptyState compact className="border-t-0" icon={KeyRound} title="No session details available yet" description="This session will appear after the next authenticated refresh." /> : null}</div>
      <Disclosure className="mt-4 py-4"><summary>Identity provider readiness</summary><p className="mt-3 text-sm text-text-secondary">Threadline has standards-compatible OpenID Connect and PKCE configuration foundations. No external provider has been configured or verified, so password sign-in remains the supported method.</p></Disclosure>
    </SectionContent></Section> : null}

    {!section || section === "support" ? user?.role === "family" ? <div className="family-support">
      <div className="family-support-grid" data-has-guides={Boolean(supportPatientId)}>
        {supportPatientId ? <Section>
          <SectionHeader heading="Quick help" description="Go straight to what you need." />
          <SectionContent>
            <nav aria-label="Family help shortcuts" className="family-support-shortcuts">
              {[
                { section: "questionnaires" as const, label: "Assessment", description: "Open questionnaires and your saved answers.", icon: ClipboardList },
                { section: "understanding" as const, label: "Your story", description: "Keep observations and updates together.", icon: Info },
                { section: "sharing" as const, label: "Care team", description: "Read and send messages to your care team.", icon: MessageCircle },
              ].map(({ section: destination, label, description, icon: Icon }) => <a key={destination} className="family-support-shortcut" href={locationHref(familyLocation(supportPatientId, destination))}>
                <Icon aria-hidden="true" /><span><span className="family-support-shortcut-title">{label}</span><span className="family-support-shortcut-description">{description}</span></span><ArrowRight aria-hidden="true" />
              </a>)}
            </nav>
          </SectionContent>
        </Section> : null}
        <FamilySurface aria-label="Contact support">
          <SectionHeader variant="embedded" heading="Contact support" description="For help with your account or using Threadline." />
          <SectionContent variant="flush">
            <form className="family-support-form" aria-label="Contact Threadline support" onSubmit={submitSupport}>
              <FormField label="Category"><Select className="mt-2" value={supportCategory} disabled={supportPending} onChange={(event) => setSupportCategory(event.target.value)}><option value="technical">Technical problem</option><option value="account_access">Account and access</option><option value="measurement_completion">Measurement completion</option><option value="report_generation">Report generation</option><option value="communication_delivery">Communication delivery</option><option value="information_sharing">Information sharing</option><option value="privacy">Privacy concern</option><option value="other">Other</option></Select></FormField>
              <div>
                <FormField label="Brief subject" required><Input className="mt-2" value={supportSubject} readOnly={supportPending} onChange={(event) => setSupportSubject(event.target.value)} minLength={3} maxLength={160} placeholder="For example, trouble opening a questionnaire" aria-describedby={supportPrivacyId} required /></FormField>
                <p id={supportPrivacyId} className="family-support-privacy">Do not include patient names, questionnaire responses or clinical details.</p>
              </div>
              <Button className="family-support-submit" variant="brand" type="submit" isLoading={supportPending}>{supportPending ? "Recording request…" : "Request support"}</Button>
            </form>
          </SectionContent>
        </FamilySurface>
      </div>
      <p className="family-support-service-note">Threadline support is not an emergency service and is not continuously monitored.</p>
    </div> : <Section><SectionHeader><div className="flex items-center gap-3"><CircleHelp className="h-5 w-5 text-primary" /><SectionHeading>Quick start and support</SectionHeading></div></SectionHeader><SectionContent>
      <ol className="grid gap-3 text-sm sm:grid-cols-3"><li className="rounded-xl bg-workspace-bg p-4"><strong>1. Confirm access</strong><span className="mt-1 block text-text-secondary">Complete account and approval steps.</span></li><li className="rounded-xl bg-workspace-bg p-4"><strong>2. Configure monitoring</strong><span className="mt-1 block text-text-secondary">Use an approved synthetic record and plan.</span></li><li className="rounded-xl bg-workspace-bg p-4"><strong>3. Review progress</strong><span className="mt-1 block text-text-secondary">Check responses before clinical review.</span></li></ol>
      <form className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]" onSubmit={submitSupport}><FormField className="text-sm font-semibold" label="Category"><Select className="mt-2" value={supportCategory} onChange={(event) => setSupportCategory(event.target.value)}><option value="technical">Technical problem</option><option value="account_access">Account and access</option><option value="measurement_completion">Measurement completion</option><option value="report_generation">Report generation</option><option value="communication_delivery">Communication delivery</option><option value="information_sharing">Information sharing</option><option value="privacy">Privacy concern</option><option value="other">Other</option></Select></FormField><FormField className="text-sm font-semibold" label="Brief subject" required><Input className="mt-2" value={supportSubject} onChange={(event) => setSupportSubject(event.target.value)} minLength={3} maxLength={160} required /></FormField><Button className="self-end" type="submit">Request support</Button></form>
      <p className="mt-3 text-xs text-text-secondary">Do not include patient names, questionnaire responses or clinical details. Threadline support is not an emergency service and is not continuously monitored.</p>
    </SectionContent></Section> : null}

    {!section || section === "security" ? <Section><SectionHeader><div className="flex items-center gap-3"><Database className="h-5 w-5 text-primary" /><SectionHeading>Data access and correction</SectionHeading></div></SectionHeader><SectionContent>
      <p className="text-sm text-text-secondary">Structured patient export remains available within each authorised patient record. Access revocation, correction, retention and deletion are separate governed processes.</p>
      <Disclosure className="mt-4 py-4"><summary>Request a record correction</summary><form className="mt-4 grid gap-3" onSubmit={submitCorrection}><FormField className="text-sm font-semibold" label="Record reference" required><Input className="mt-2" value={correctionReference} onChange={(event) => setCorrectionReference(event.target.value)} placeholder="Export, account or record identifier" required /></FormField><FormField className="text-sm font-semibold" label="Requested correction" required><Textarea className="mt-2" value={correctionText} onChange={(event) => setCorrectionText(event.target.value)} minLength={3} maxLength={2000} required /></FormField><Button className="justify-self-start" type="submit">Record correction request</Button></form></Disclosure>
      <Disclosure className="mt-4 py-4"><summary>Processing locations</summary><ul className="mt-3 space-y-2 text-sm">{operations.governanceConfiguration?.processorLocations.map((processor, index) => <li key={index}><strong>{processor.component}</strong><span className="block text-text-secondary">{processor.configuredRegion}. {processor.assurance}</span></li>)}</ul><p className="mt-3 text-xs text-text-secondary">Australian database hosting does not establish end-to-end Australian data residency.</p></Disclosure>
      {ownEntitlements.length ? <div className="mt-4 border-t border-divider pt-4"><p className="text-sm font-semibold">Access entitlement</p><p className="mt-1 text-sm text-text-secondary">{ownEntitlements.map((item, index) => <span key={item.id}>{index ? ", " : ""}<Badge tone={item.status === "active" ? "success" : item.status === "evaluation" ? "info" : "neutral"}>{item.status}</Badge></span>)}. Payment collection is disabled.</p></div> : null}
    </SectionContent></Section> : null}
  </>;
}
