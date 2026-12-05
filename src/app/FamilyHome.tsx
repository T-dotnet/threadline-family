import { FamilyChoiceButton } from "../ui/family";
import { Disclosure } from "../ui/disclosure";
import { Plus, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { PageContainer, Section, SectionContent, SectionHeader } from "../ui/section";
import { Input, Select, Checkbox } from "../ui/input";
import { FamilyStory } from "./StoryRecord";
import { useDemo } from "./use-demo";
import { displayDate } from "../domain/longitudinal";
import { featureFlags } from "../lib/feature-flags";
import { ThreadlineFamilyHome, type FamilyHomeProps } from "./ThreadlineFamilyHome";

export function FamilyHome({ onOpenPatient, onOpenQuestionnaire, onOpenThread = () => undefined, location, onLocationChange }: FamilyHomeProps) {
  if (featureFlags.threadChapters) return <ThreadlineFamilyHome onOpenPatient={onOpenPatient} onOpenQuestionnaire={onOpenQuestionnaire} onOpenThread={onOpenThread} location={location} onLocationChange={onLocationChange} />;
  const { state, store, user, addPatient, acceptPatientInvitation, recordConsentEvent } = useDemo();
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [showChildForm, setShowChildForm] = useState(false);
  const [childName, setChildName] = useState("");
  const [childAge, setChildAge] = useState("");
  const [authorityConfirmed, setAuthorityConfirmed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  if (!user) return null;

  const patients = store.accessiblePatients(state, user);
  const patient = patients.find((item) => item.id === selectedPatientId) ?? patients[0];
  const hasConnectedClinician = (patientId: string) => state.relationships.some((relationship) => relationship.patientId === patientId && relationship.status === "active" && (relationship.role === "lead_clinician" || relationship.role === "clinician"));
  const clinicianConnected = patient ? hasConnectedClinician(patient.id) : false;
  const scheduledReview = patient ? state.reviewInstances
    .filter((review) => review.patientId === patient.id && review.scheduledOn && !["approved", "shared", "superseded", "cancelled"].includes(review.status))
    .sort((left, right) => String(left.scheduledOn).localeCompare(String(right.scheduledOn)))[0]?.scheduledOn ?? patient.nextReviewDate : null;
  const invitations = (state.patientInvitations ?? []).filter((item) => item.status === "pending");

  async function createChild(event: FormEvent) {
    event.preventDefault();
    const age = Number(childAge);
    if (!childName.trim() || !Number.isInteger(age) || age < 1 || age > 17 || !authorityConfirmed) return;
    try {
      await addPatient({ givenName: childName.trim(), age, mode: "family_independent", authorityBasis: "Family account holder declared guardian or other lawful authority for this synthetic child record" });
      setChildName("");
      setAuthorityConfirmed(false);
      setShowChildForm(false);
      setNotice("Independent synthetic child record created with an auditable authority declaration.");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Unable to create the child record.");
    }
  }

  async function acceptInvitation(invitation: (typeof invitations)[number]) {
    if (!authorityConfirmed) return;
    await recordConsentEvent({ patientId: invitation.patientId, purpose: "care_team_access", decision: "granted", authorityBasis: "Family account holder confirmed authority and accepted patient-scoped access", relatedInvitationId: invitation.id, scope: { relationship_role: invitation.role, patient_scoped: true } });
    await acceptPatientInvitation(invitation.id);
    setAuthorityConfirmed(false);
    setNotice("Patient-scoped invitation accepted.");
  }

  const childForm = <Section className="mt-5"><SectionContent className=""><form className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem] lg:grid-cols-[minmax(0,1fr)_7rem_auto] sm:items-end" onSubmit={(event) => void createChild(event)}><label className="text-sm font-semibold">Child first name<Input className="mt-2" value={childName} onChange={(event) => setChildName(event.target.value)} required /></label><label className="text-sm font-semibold">Age<Input className="mt-2" type="number" min={1} max={17} value={childAge} onChange={(event) => setChildAge(event.target.value)} required /></label><Button type="submit" disabled={!authorityConfirmed}><Plus className="h-4 w-4" aria-hidden="true" />Create synthetic record</Button><label className="flex items-start gap-3 text-sm text-text-secondary sm:col-span-2 lg:col-span-3"><Checkbox className="mt-1 h-4 w-4"  checked={authorityConfirmed} onChange={(event) => setAuthorityConfirmed(event.target.checked)} /><span>I confirm that I am a guardian or otherwise have appropriate authority for this synthetic child record.</span></label></form><p className="mt-3 text-xs text-text-secondary">This creates an independent family-monitoring record, not a clinical record.</p></SectionContent></Section>;

  if (!patient) return <PageContainer><div className="rounded-feature bg-primary-light p-6 md:p-8"><p className="text-xs font-semibold uppercase tracking-label text-primary">One child. One evolving Thread.</p><h1 className="mt-2 font-serif text-4xl text-heading">Begin your Thread anywhere.</h1><p className="mt-3 text-text-secondary">It begins with the first thing you add and grows with your child. Continue the Thread in Threadline, at your own pace.</p></div><p className="mt-5 text-sm text-text-secondary">Create a labelled synthetic child record or accept a clinician invitation. Independent monitoring is not clinician-directed care.</p>{invitations.map((invitation) => <Invitation key={invitation.id} invitation={invitation} authorityConfirmed={authorityConfirmed} setAuthorityConfirmed={setAuthorityConfirmed} onAccept={() => void acceptInvitation(invitation)} />)}{childForm}{notice ? <p role="status" className="mt-4 rounded-xl bg-info-light p-3 text-sm text-info">{notice}</p> : null}</PageContainer>;

  return <PageContainer>
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><Badge tone={clinicianConnected ? "success" : "info"}>{clinicianConnected ? "Clinician connected" : "Independent monitoring"}</Badge>{patients.length > 1 ? <label className="text-sm font-semibold text-heading">Child<Select className="mt-2" value={patient.id} onChange={(event) => setSelectedPatientId(event.target.value)}>{patients.map((item) => <option key={item.id} value={item.id}>{item.givenName}</option>)}</Select></label> : null}</div><div className="flex flex-wrap gap-2"><Button variant="ghost" onClick={() => onOpenPatient(patient.id)}>Open full record</Button><Button variant="secondary" onClick={() => setShowChildForm((value) => !value)}><Plus className="h-4 w-4" aria-hidden="true" />Add child</Button></div></div>
    {clinicianConnected ? <div className="mt-5 rounded-2xl border border-success/20 bg-success-light p-4 text-sm text-success"><p className="font-semibold">Care team connected</p><p className="mt-1">An active clinician is connected to this record. {scheduledReview ? `The next clinical review is scheduled for ${displayDate(scheduledReview)}.` : "No clinical review is currently scheduled."}</p></div> : <div className="mt-5 rounded-2xl border border-info/20 bg-info-light p-4 text-sm text-info"><p className="font-semibold">Independent family record</p><p className="mt-1">No active clinician is connected, so entries are not reviewed clinically. You can keep a record and choose to share it later. Threadline does not interpret results.</p></div>}
    {notice ? <p role="status" className="mt-4 rounded-xl bg-info-light p-3 text-sm text-info">{notice}</p> : null}
    {showChildForm ? childForm : null}
    {invitations.length ? <Section className="mt-5"><SectionHeader heading="Invitations"></SectionHeader><SectionContent className="space-y-3">{invitations.map((invitation) => <Invitation key={invitation.id} invitation={invitation} authorityConfirmed={authorityConfirmed} setAuthorityConfirmed={setAuthorityConfirmed} onAccept={() => void acceptInvitation(invitation)} />)}</SectionContent></Section> : null}
    {patients.length > 1 ? <Disclosure className="mt-5 py-4"><summary>All children</summary><div className="mt-3 grid gap-3 sm:grid-cols-2">{patients.map((item) => <FamilyChoiceButton variant="profile" selected={patient.id === item.id} key={item.id} onClick={() => setSelectedPatientId(item.id)}><UserRound className="h-5 w-5 text-primary" aria-hidden="true" /><span><span className="block font-semibold">{item.givenName}</span><span className="text-sm text-text-secondary">Age {item.age}, {hasConnectedClinician(item.id) ? "connected" : "independent"}</span></span></FamilyChoiceButton>)}</div></Disclosure> : null}
    <div className="mt-7"><FamilyStory patientId={patient.id} onOpenCheckIn={() => onOpenPatient(patient.id, "evidence")} onOpenSharing={onOpenThread} /></div>
  </PageContainer>;
}

function Invitation({ invitation, authorityConfirmed, setAuthorityConfirmed, onAccept }: { invitation: { id: string; invitedDisplayName?: string; expiresAt: string }; authorityConfirmed: boolean; setAuthorityConfirmed(value: boolean): void; onAccept(): void }) {
  return <Section className="mt-4 py-4"><p className="font-semibold">Invitation for {invitation.invitedDisplayName || "your family"}</p><p className="mt-1 text-sm text-text-secondary">This grants access only to the invited synthetic child record and expires {new Date(invitation.expiresAt).toLocaleDateString("en-AU")}.</p><label className="mt-3 flex items-start gap-3 text-sm text-text-secondary"><Checkbox className="mt-1 h-4 w-4"  checked={authorityConfirmed} onChange={(event) => setAuthorityConfirmed(event.target.checked)} /><span>I confirm appropriate authority for this patient-scoped access.</span></label><Button className="mt-3" disabled={!authorityConfirmed} onClick={onAccept}>Accept invitation</Button></Section>;
}
