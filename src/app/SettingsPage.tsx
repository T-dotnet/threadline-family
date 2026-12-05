import { FormField } from "../ui/form";
import { FeedbackNotice, useFeedback } from "../ui/save-feedback";
import { Disclosure } from "../ui/disclosure";
import { Bell, Building2, CheckCircle2, MailCheck, MessageSquare, ShieldCheck, UserRound } from "lucide-react";
import { useContext, useEffect, useState, type FormEvent } from "react";
import { useDemo } from "./use-demo";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, Section, SectionContent, SectionHeader, PageHeader } from "../ui/section";
import { Input, Select, Checkbox } from "../ui/input";
import { EvidenceLibrary } from "./EvidenceLibrary";
import { LegalCentre } from "./LegalCentre";
import { LegalDocumentView } from "./LegalDocumentView";
import { AccountOperationsPanel } from "./AccountOperationsPanel";
import { ConnectedProductsPanel } from "./ConnectedProductsPanel";
import { CareTeam, Profile } from "./PatientWorkspace";
import { CareModeTransitionPanel } from "./GoalD2Panels";
import { FamilyPatientContext } from "./FamilyWorkspaceShell";
import { homeLocation, locationHref, settingsSectionLabels, type SettingsSection } from "./app-navigation";
import { UtilityPageTemplate } from "./UtilityPageTemplate";
import { SideMenuLayout } from "../ui/side-menu-layout";

const sectionDescriptions: Record<SettingsSection, string> = {
  account: "Your personal details and professional information.",
  notifications: "Choose your reminders, time zone and verified delivery contacts.",
  practice: "Manage your practice membership and organisation invitations. Client access still requires an explicit care relationship.",
  connections: "Manage the products connected to your account.",
  permissions: "See who is connected to this child's record and manage your family's sharing permissions.",
  security: "Manage sessions, data requests and account closure. Client-specific sharing and permissions stay within each client record.",
  support: "Find your next steps or contact Threadline support.",
  evidence: "Explore the sources that inform Threadline.",
  legal: "Review policy documents, recorded acceptances and consent history.",
};
const resourceSections: SettingsSection[] = ["support", "evidence", "legal"];

export function SettingsPage({ initialEvidenceKey = null, onEvidenceClose, section, policyKey, onSectionChange, patientId }: { initialEvidenceKey?: string | null; onEvidenceClose?(): void; section?: SettingsSection; policyKey?: string; onSectionChange?(section: SettingsSection, policyKey?: string, settingsPatientId?: string): void; patientId?: string | null }) {
  const { state, store, user, localPreview, createPractice, setNotificationPreferences, requestSmsContactVerification, confirmSmsContactVerification, revokeDeliveryContact, updateOwnProfile, resendEmailVerification, requestAccountClosure, cancelAccountClosureRequest } = useDemo();
  const familyPatientId = useContext(FamilyPatientContext);
  const family = user?.role === "family";
  const familyPatients = family ? store.accessiblePatients(state, user) : [];
  const familyPatient = familyPatients.find((item) => item.id === (patientId ?? familyPatientId)) ?? familyPatients[0];
  const [practiceName, setPracticeName] = useState("");
  const { notice, kind: noticeKind, setNotice, setError } = useFeedback();
  const [localSection, setLocalSection] = useState<SettingsSection>(initialEvidenceKey ? "evidence" : "account");
  const [localPolicyKey, setLocalPolicyKey] = useState<string | undefined>();
  const requestedSection = section ?? localSection;
  const selectedSection = (requestedSection === "practice" && user?.role !== "clinician") || (requestedSection === "connections" && user?.role === "clinician") || (requestedSection === "permissions" && !family) ? "account" : requestedSection;
  const legalPolicyKey = policyKey ?? localPolicyKey;
  function openSection(next: SettingsSection, policy?: string) {
    setNotice(null);
    if (onSectionChange) onSectionChange(next, policy, familyPatient?.id);
    else { setLocalSection(next); setLocalPolicyKey(policy); if (next === "account") onEvidenceClose?.(); }
  }
  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [professionalTitle, setProfessionalTitle] = useState(user?.professionalTitle ?? "");
  const [registrationAuthority, setRegistrationAuthority] = useState(user?.registrationAuthority ?? "");
  const [registrationNumber, setRegistrationNumber] = useState(user?.registrationNumber ?? "");
  const [practiceAffiliation, setPracticeAffiliation] = useState(user?.practiceAffiliation ?? "");
  const [closureReason, setClosureReason] = useState("");
  const preference = state.notificationPreferences.find((item) => item.userId === user?.id);
  const emailContact = state.communicationDeliveryContacts.find((item) => item.userId === user?.id && item.channel === "email");
  const smsContact = state.communicationDeliveryContacts.find((item) => item.userId === user?.id && item.channel === "sms");
  const closureRequest = state.accountClosureRequests?.find((item) => item.userId === user?.id && item.status === "pending");
  const [preferredChannel, setPreferredChannel] = useState<"email" | "sms" | "email_and_sms">(preference?.preferredChannel ?? "email");
  const [optionalReminders, setOptionalReminders] = useState(preference?.optionalRemindersEnabled ?? true);
  const [emailEnabled, setEmailEnabled] = useState(preference?.emailRemindersEnabled ?? true);
  const [smsAvailable, setSmsAvailable] = useState(preference?.smsAvailable ?? false);
  const [smsEnabled, setSmsEnabled] = useState(preference?.smsRemindersEnabled ?? false);
  const [smsLast4, setSmsLast4] = useState(preference?.smsContactLast4 ?? "");
  const [timezone, setTimezone] = useState(preference?.timezone ?? "Australia/Sydney");
  const [smsNumber, setSmsNumber] = useState(user?.phone ?? "");
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationPending, setVerificationPending] = useState(false);
  const [contactBusy, setContactBusy] = useState(false);
  useEffect(() => { if (initialEvidenceKey) setLocalSection("evidence"); }, [initialEvidenceKey]);
  useEffect(() => {
    const verified = smsContact?.status === "verified";
    setSmsAvailable(verified);
    setSmsLast4(verified ? (user?.phone ?? "").replace(/\D/g, "").slice(-4) : "");
    if (!verified) { setSmsEnabled(false); setPreferredChannel((value) => value === "email_and_sms" || value === "sms" ? "email" : value); }
  }, [smsContact?.status, user?.phone]);

  async function createPracticeMembership(event: FormEvent) {
    event.preventDefault();
    try { await createPractice(practiceName); setPracticeName(""); setNotice("Practice membership created."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create practice."); }
  }
  async function saveNotifications(event: FormEvent) {
    event.preventDefault(); setNotice(null);
    try {
      await setNotificationPreferences({ preferredChannel, optionalReminders, emailEnabled, smsEnabled, smsAvailable, smsContactLast4: smsLast4, timezone, recordSmsConsent: smsAvailable && smsEnabled });
      setNotice("Notification preferences saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save notification preferences."); }
  }
  async function saveProfile(event: FormEvent) {
    event.preventDefault(); setNotice(null);
    try {
      await updateOwnProfile({ displayName, phone, professionalTitle, registrationAuthority, registrationNumber, practiceAffiliation });
      setEditingProfile(false); setNotice("Profile information saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save profile."); }
  }
  async function sendSmsVerification() {
    setContactBusy(true); setNotice(null);
    try {
      await updateOwnProfile({ displayName, phone: smsNumber, professionalTitle, registrationAuthority, registrationNumber, practiceAffiliation });
      await requestSmsContactVerification(smsNumber);
      setVerificationPending(true); setNotice("A six-digit verification code was sent to the mobile number shown.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to send the verification code."); }
    finally { setContactBusy(false); }
  }
  async function confirmSmsVerification() {
    setContactBusy(true); setNotice(null);
    try { await confirmSmsContactVerification(verificationCode); setVerificationCode(""); setVerificationPending(false); setNotice("SMS contact verified."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to verify the code."); }
    finally { setContactBusy(false); }
  }
  async function submitClosure(event: FormEvent) {
    event.preventDefault(); setNotice(null);
    try { await requestAccountClosure(closureReason); setClosureReason(""); setNotice("Account closure request recorded. Access remains unchanged during review."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to record the closure request."); }
  }

  const accountSections: SettingsSection[] = ["account", "notifications", user?.role === "clinician" ? "practice" : "connections", ...(family ? ["permissions" as const] : []), "security"];
  const navigationItems = (sections: SettingsSection[]) => sections.map((value) => ({ value, label: settingsSectionLabels[value], href: locationHref({ ...homeLocation, page: "settings", settingsSection: value, ...(familyPatient ? { settingsPatientId: familyPatient.id } : {}) }) }));
  const showingPolicy = selectedSection === "legal" && Boolean(legalPolicyKey);
  const description = family && selectedSection === "account" ? "Your personal details and contact information."
    : family && selectedSection === "connections" ? familyPatient ? `Manage the products connected to ${familyPatient.givenName}'s record.` : "Manage the products connected to your child's record."
    : family && selectedSection === "security" ? "Manage sessions, data requests and account closure."
    : sectionDescriptions[selectedSection];

  if (family && (selectedSection === "support" || selectedSection === "evidence" || selectedSection === "legal")) return <UtilityPageTemplate title={settingsSectionLabels[selectedSection]} description={description} showHeader={selectedSection !== "evidence"}>
    <FeedbackNotice tone={noticeKind}>{notice}</FeedbackNotice>
    {selectedSection === "support" ? <AccountOperationsPanel section="support" supportPatientId={familyPatient?.id} onNotice={setNotice} onError={setError} /> : selectedSection === "evidence" ? <EvidenceLibrary embedded initialExplanationKey={initialEvidenceKey} /> : <LegalCentre showHeader={false} presentation="tabs" policyKey={legalPolicyKey} onOpenDocument={(key) => openSection("legal", key)} />}
  </UtilityPageTemplate>;

  return <UtilityPageTemplate title="Settings" description="Manage your profile, preferences and access." showHeader={family}>
    <SideMenuLayout title="Settings" showTitle={false} value={selectedSection} onChange={openSection} contentKey={`${selectedSection}/${legalPolicyKey ?? ""}/${familyPatient?.id ?? ""}`} groups={[
      { label: "Account", showLabel: false, navigationLabel: "Account settings", items: navigationItems(accountSections) },
      ...(!family ? [{ label: "Help and resources", items: navigationItems(resourceSections) }] : []),
    ]}>
      {!family && selectedSection !== "evidence" && !showingPolicy ? <PageHeader title={settingsSectionLabels[selectedSection]} description={description} /> : null}
      <FeedbackNotice tone={noticeKind}>{notice}</FeedbackNotice>
      <div hidden={selectedSection !== "account"} className="space-y-6">
      <Section><SectionHeader heading="Personal details"></SectionHeader><SectionContent><div className="flex items-start gap-3"><UserRound className="h-5 w-5 shrink-0 text-primary" /><div className="min-w-0 flex-1"><div className="grid gap-3 sm:grid-cols-2"><div><p className="text-xs text-text-secondary">Name</p><p className="mt-1 font-semibold">{user?.displayName}</p></div><div><p className="text-xs text-text-secondary">Email</p><p className="mt-1 break-all font-semibold">{user?.email ?? "Account email"}</p><p className="mt-1"><Badge tone={user?.emailVerified ? "success" : "warning"}>{user?.emailVerified ? "Verified" : "Verification required"}</Badge></p></div>{user?.role === "clinician" ? <><div><p className="text-xs text-text-secondary">Professional title</p><p className="mt-1 font-semibold">{user.professionalTitle || "Not supplied"}</p></div><div><p className="text-xs text-text-secondary">Registration reference</p><p className="mt-1 font-semibold">{user.registrationAuthority && user.registrationNumber ? `${user.registrationAuthority} ${user.registrationNumber}` : "Not supplied"}</p></div></> : null}</div><div className="mt-4 flex flex-wrap gap-2"><Button variant="secondary" onClick={() => setEditingProfile((value) => !value)}>{editingProfile ? "Cancel changes" : "Edit profile"}</Button>{!user?.emailVerified && !localPreview ? <Button variant="ghost" onClick={() => void resendEmailVerification().then(setNotice).catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to request verification."))}><MailCheck className="h-4 w-4" />Resend verification</Button> : null}</div></div></div>
        {editingProfile ? <form className="divider-row mt-5 grid gap-4 py-5 sm:grid-cols-2" onSubmit={saveProfile}><FormField className="text-sm font-semibold sm:col-span-2" label="Full name" required><Input className="mt-2" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required /></FormField><FormField className="text-sm font-semibold sm:col-span-2" label="Contact phone"><Input className="mt-2" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></FormField>{user?.role === "clinician" ? <><FormField className="text-sm font-semibold" label="Professional title"><Input className="mt-2" value={professionalTitle} onChange={(event) => setProfessionalTitle(event.target.value)} /></FormField><FormField className="text-sm font-semibold" label="Practice affiliation"><Input className="mt-2" value={practiceAffiliation} onChange={(event) => setPracticeAffiliation(event.target.value)} /></FormField><FormField className="text-sm font-semibold" label="Registration authority"><Input className="mt-2" value={registrationAuthority} onChange={(event) => setRegistrationAuthority(event.target.value)} /></FormField><FormField className="text-sm font-semibold" label="Registration number"><Input className="mt-2" value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} /></FormField></> : null}<Button className="sm:col-span-2 sm:justify-self-start" type="submit">Save profile</Button></form> : null}
      </SectionContent></Section>
      </div>
      <div hidden={selectedSection !== "notifications"} className="space-y-6">
      <Section><SectionHeader heading="Reminder preferences"></SectionHeader><SectionContent><div className="flex items-start gap-3"><Bell className="h-5 w-5 shrink-0 text-primary" /><form className="w-full" onSubmit={saveNotifications}><p className="text-sm text-text-secondary">Choose optional reminders. Necessary account and security messages are not controlled by reminder opt-out settings.</p><div className="mt-4 grid gap-4 sm:grid-cols-2"><FormField className="text-sm font-semibold" label="Preferred channel"><Select className="mt-2" value={preferredChannel} onChange={(event) => setPreferredChannel(event.target.value as typeof preferredChannel)}><option value="email">Email</option><option value="sms" disabled={!smsAvailable}>SMS</option><option value="email_and_sms" disabled={!smsAvailable}>Email and SMS</option></Select></FormField><FormField className="text-sm font-semibold" label="Time zone"><Select className="mt-2" value={timezone} onChange={(event) => setTimezone(event.target.value)}><option value="Australia/Sydney">Australia/Sydney</option><option value="Australia/Melbourne">Australia/Melbourne</option><option value="Australia/Brisbane">Australia/Brisbane</option><option value="Australia/Adelaide">Australia/Adelaide</option><option value="Australia/Perth">Australia/Perth</option></Select></FormField></div><div className="mt-4 space-y-3"><label className="flex items-start gap-3 text-sm"><Checkbox className="mt-1 h-4 w-4"  checked={optionalReminders} onChange={(event) => setOptionalReminders(event.target.checked)} /><span><strong>Optional reminders</strong><span className="block text-text-secondary">Upcoming and overdue measurement or review reminders.</span></span></label><label className="flex items-start gap-3 text-sm"><Checkbox className="mt-1 h-4 w-4"  checked={emailEnabled} onChange={(event) => setEmailEnabled(event.target.checked)} /><span><strong>Email reminders</strong><span className="block text-text-secondary">Uses the verified email address on your account.</span></span></label><label className="flex items-start gap-3 text-sm"><Checkbox className="mt-1 h-4 w-4"  checked={smsAvailable} disabled /><span><strong>Verified SMS contact</strong><span className="block text-text-secondary">Available only after account-bound mobile verification.</span></span></label>{smsAvailable ? <div className="grid gap-3 sm:grid-cols-2"><FormField className="text-sm font-semibold" label="Last four phone digits"><Input className="mt-2" inputMode="numeric" maxLength={4} value={smsLast4} readOnly /></FormField><label className="flex items-center gap-3 self-end pb-3 text-sm"><Checkbox className="h-4 w-4"  checked={smsEnabled} onChange={(event) => setSmsEnabled(event.target.checked)} /><span><strong>Consent to SMS reminders</strong><span className="block text-text-secondary">Send restricted, consented reminders to this verified contact.</span></span></label></div> : null}</div><Button className="mt-4" type="submit">Save notification preferences</Button></form></div></SectionContent></Section>

      <Section><SectionHeader heading="Delivery contacts"></SectionHeader><SectionContent><p className="text-sm text-text-secondary">Notification delivery requires a connected account. Local reminder preferences can be saved here; no messages are sent from this checkpoint.</p><div className="mt-4 grid gap-4 sm:grid-cols-2"><Section className="py-4"><div className="flex items-center gap-2"><MailCheck className="h-5 w-5 text-primary" /><p className="font-semibold">Email</p></div><p className="mt-2 text-sm">{emailContact?.destinationMask ?? user?.email ?? "Account email"}</p><p className="mt-1 text-xs text-text-secondary">{emailContact?.status === "verified" ? "Verified through your signed-in account" : "Account email verification required"}</p></Section><Section className="py-4"><div className="flex items-center gap-2"><MessageSquare className="h-5 w-5 text-primary" /><p className="font-semibold">SMS</p>{smsContact?.status === "verified" ? <CheckCircle2 className="h-4 w-4 text-primary" aria-label="Verified" /> : null}</div>{smsContact?.status === "verified" ? <><p className="mt-2 text-sm">{smsContact.destinationMask}</p><p className="mt-1 text-xs text-text-secondary">Verified and available for consented reminders.</p><Button className="mt-3" variant="ghost" disabled={contactBusy} onClick={() => void revokeDeliveryContact("sms").then(() => setNotice("SMS contact removed.")).catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to remove the SMS contact."))}>Remove SMS contact</Button></> : <><FormField className="mt-3 block text-sm font-semibold" label="Mobile number"><Input className="mt-2" type="tel" value={smsNumber} onChange={(event) => setSmsNumber(event.target.value)} placeholder="+614..." /></FormField><Button className="mt-3" variant="secondary" disabled={Boolean(localPreview) || contactBusy || !smsNumber} onClick={() => void sendSmsVerification()}>Send verification code</Button>{verificationPending || smsContact?.status === "pending" ? <div className="mt-3"><FormField className="text-sm font-semibold" label="Six-digit code"><Input className="mt-2" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" value={verificationCode} onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, ""))} /></FormField><Button className="mt-3" disabled={contactBusy || verificationCode.length !== 6} onClick={() => void confirmSmsVerification()}>Verify mobile</Button></div> : null}</>}</Section></div><p className="mt-4 text-xs text-text-secondary">Verification requests are rate-limited. Delivery remains capped at 25 emails and 5 single-unit SMS messages per day across the private environment.</p></SectionContent></Section>
      </div>
      <div hidden={selectedSection !== "practice"} className="space-y-6">
      {user?.role === "clinician" ? <Section><SectionHeader heading="Practice membership"></SectionHeader><SectionContent><p className="text-sm text-text-secondary">Practice membership is optional. It never grants access to every patient in a practice. Patient access still requires an explicit care relationship.</p><div className="mt-4 space-y-2">{(state.practices ?? []).map((practice) => <Section key={practice.id} className="flex items-center gap-3 py-4"><Building2 className="h-5 w-5 text-primary" /><div><p className="font-semibold">{practice.practiceName}</p><p className="mt-1"><Badge tone="info" className="capitalize">{practice.role}</Badge></p></div></Section>)}</div>{(state.practices ?? []).length === 0 ? <form className="mt-5 flex flex-col gap-3 sm:flex-row" onSubmit={createPracticeMembership}><FormField className="flex-1 text-sm font-semibold" label="Practice name" required><Input className="mt-2" value={practiceName} onChange={(event) => setPracticeName(event.target.value)} required /></FormField><Button className="self-end" type="submit">Create practice</Button></form> : null}</SectionContent></Section> : null}
        <AccountOperationsPanel section="practice" onNotice={setNotice} onError={setError} />
      </div>
      {user?.role !== "clinician" ? <div hidden={selectedSection !== "connections"}>{family ? familyPatient ? <ConnectedProductsPanel key={familyPatient.id} patientId={familyPatient.id} showHeader={false} /> : <EmptyState title="No family record is connected" description="A child's record will appear here when you have access." /> : <ConnectedProductsPanel showHeader={false} />}</div> : null}
      {family && selectedSection === "permissions" ? familyPatient ? <div key={familyPatient.id} className="space-y-8"><CareTeam patientId={familyPatient.id} /><Profile patientId={familyPatient.id} /><CareModeTransitionPanel patientId={familyPatient.id} /></div> : <EmptyState title="No family record is connected" description="A child's record will appear here when you have access." /> : null}
      <div hidden={selectedSection !== "security"} className="space-y-6">
        <AccountOperationsPanel section="security" onNotice={setNotice} onError={setError} />
      {user?.role === "clinician" ? <Section><SectionHeader heading="Client connections and permissions"></SectionHeader><SectionContent><p className="max-w-prose text-sm leading-6 text-text-secondary">Manage connected products and review permissions in the Sharing section of each client record.</p><a href="#/clients" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-link underline underline-offset-4">Open clients</a></SectionContent></Section> : null}

      <Section><SectionHeader heading="Account closure"></SectionHeader><SectionContent><div className="flex items-start gap-3"><ShieldCheck className="h-5 w-5 shrink-0 text-primary" /><div><p className="font-semibold">Synthetic data only</p><p className="mt-2 text-sm text-text-secondary">Data is stored in an independent Threadline application environment with row-level security. Password recovery is available from the sign-in screen.</p></div></div><Disclosure className="mt-5 py-4"><summary>Request account closure</summary>{closureRequest ? <div className="mt-3"><p className="text-sm text-text-secondary">Your request is pending. Access remains unchanged while an administrator reviews data retention and relationship obligations.</p><Button className="mt-3" variant="secondary" onClick={() => void cancelAccountClosureRequest(closureRequest.id).then(() => setNotice("Account closure request cancelled.")).catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to cancel the closure request."))}>Cancel closure request</Button></div> : <form className="mt-3" onSubmit={submitClosure}><p className="text-sm text-text-secondary">This records a request. It does not immediately delete clinical provenance, audit records or shared records.</p><label className="mt-3 block text-sm font-semibold">Reason <span className="font-normal text-text-secondary">(optional)</span><Input className="mt-2" value={closureReason} onChange={(event) => setClosureReason(event.target.value)} /></label><Button className="mt-3" variant="danger" type="submit">Request account closure</Button></form>}</Disclosure><p className="mt-4 text-xs text-text-secondary">Policy acceptance is versioned and purpose-specific consent events are append-only. Demonstration drafts are clearly labelled and are not represented as final production wording.</p></SectionContent></Section>

      <Section><SectionHeader heading="Account activity"></SectionHeader><SectionContent><p className="text-sm text-text-secondary">{state.auditEvents.length} authorised audit events are visible to this account. Clinical payloads are not written into audit details.</p></SectionContent></Section>
      </div>
      <div hidden={selectedSection !== "support"} className="space-y-6"><AccountOperationsPanel section="support" onNotice={setNotice} onError={setError} /></div>
      {selectedSection === "evidence" ? <EvidenceLibrary embedded initialExplanationKey={initialEvidenceKey} /> : null}
      {selectedSection === "legal" ? showingPolicy ? <LegalDocumentView embedded withinSettings policyKey={legalPolicyKey} onBack={() => openSection("legal")} /> : <LegalCentre showHeader={false} onOpenDocument={(key) => openSection("legal", key)} /> : null}
    </SideMenuLayout>
  </UtilityPageTemplate>;
}
