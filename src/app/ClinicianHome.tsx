import { PageContainer } from "../ui/section";
import { Disclosure } from "../ui/disclosure";
import { AlertCircle, CalendarDays, CheckCircle2 } from "lucide-react";
import { isOpenRequest } from "../domain/collection";
import { displayDate } from "../domain/longitudinal";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Section, SectionContent, SectionHeader } from "../ui/section";
import { useDemo } from "./use-demo";
import { featureFlags } from "../lib/feature-flags";
import { ThreadlineClinicianHome } from "./ThreadlineClinicianHome";
import type { OpenPatient } from "./app-navigation";

export function ClinicianHome({ onOpenPatient }: { onOpenPatient: OpenPatient; onOpenThread?(): void }) {
  if (featureFlags.threadChapters) return <ThreadlineClinicianHome onOpenPatient={onOpenPatient} />;
  const { state, store, user, completeAction, acceptPatientInvitation } = useDemo();
  if (!user) return null;
  const patients = store.accessiblePatients(state, user);
  const patientIds = new Set(patients.map((item) => item.id));
  const today = new Date().toISOString().slice(0, 10);
  const invitations = (state.patientInvitations ?? []).filter((item) => item.status === "pending" && item.role === "clinician");
  const attention = patients.flatMap((patient) => {
    const reasons: string[] = [];
    const actions = state.actions.filter((item) => item.patientId === patient.id && item.audience === "clinician" && item.status === "open");
    const openRequests = state.measurementRequests.filter((item) => item.patientId === patient.id && isOpenRequest(item));
    const overdue = openRequests.filter((item) => item.status === "overdue").length;
    const inProgress = openRequests.filter((item) => item.status === "in_progress").length;
    const newShared = state.receivedThreadItems.filter((item) => item.patientId === patient.id && item.currentStatus !== "withdrawn" && item.clinicalStatus !== "clinician_confirmed").length;
    if (patient.nextReviewDate && patient.nextReviewDate < today) reasons.push(`Review planned for ${displayDate(patient.nextReviewDate)}`);
    if (overdue) reasons.push(`${overdue} overdue measurement request${overdue === 1 ? "" : "s"}`);
    if (inProgress) reasons.push(`${inProgress} questionnaire${inProgress === 1 ? "" : "s"} started, not finished`);
    if (newShared) reasons.push(`${newShared} shared Thread item${newShared === 1 ? "" : "s"} awaiting review`);
    reasons.push(...actions.map((item) => item.title));
    return reasons.length ? [{ patient, reasons, actions }] : [];
  });
  const upcoming = patients.filter((patient) => patient.nextReviewDate && patient.nextReviewDate >= today).sort((left, right) => (left.nextReviewDate ?? "").localeCompare(right.nextReviewDate ?? ""));

  return <PageContainer>
    <div><p className="text-xs font-semibold uppercase tracking-label text-heading">Clinician home</p><h1 className="mt-2 font-serif text-4xl text-heading">What needs your attention</h1><p className="mt-2 text-text-secondary">A patient-first view of reviews, incomplete collection and newly shared information.</p></div>

    {invitations.length ? <Section className="mt-6"><SectionHeader heading="Care team invitations"></SectionHeader><SectionContent className="space-y-3">{invitations.map((invitation) => <Section key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-semibold">Synthetic patient care team</p><p className="mt-1 text-sm text-text-secondary">Patient-scoped access only. Expires {new Date(invitation.expiresAt).toLocaleDateString("en-AU")}.</p></div><Button onClick={() => void acceptPatientInvitation(invitation.id)}>Accept invitation</Button></Section>)}</SectionContent></Section> : null}

    <section className="mt-7" aria-labelledby="attention-heading"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="attention-heading" className="font-serif text-3xl text-heading">Children needing attention</h2><p className="mt-1 text-sm text-text-secondary">Scheduling and workflow facts only. Threadline does not assign clinical priority.</p></div>{attention.length ? <Badge tone="warning">{attention.length}</Badge> : null}</div>
      {attention.length ? <div className="mt-4 space-y-4">{attention.map(({ patient, reasons, actions }) => <Section key={patient.id}><SectionContent className=""><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-serif text-2xl text-heading">{patient.givenName}</h3><ul className="mt-3 space-y-2">{reasons.map((reason) => <li key={reason} className="flex gap-2 text-sm text-text-secondary"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />{reason}</li>)}</ul></div><Button onClick={() => onOpenPatient(patient.id)}>Open {patient.givenName}</Button></div>{actions.length ? <Disclosure className="mt-4 py-3"><summary>Review workflow actions</summary><div className="mt-3 space-y-2">{actions.map((action) => <div key={action.id} className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">{action.title}</p><p className="text-xs text-text-secondary">{action.detail}</p></div><Button variant="ghost" onClick={() => completeAction(action.id)}>Mark reviewed</Button></div>)}</div></Disclosure> : null}</SectionContent></Section>)}</div> : <div className="mt-4 flex items-center gap-3 rounded-xl bg-success-light p-4 text-sm text-success"><CheckCircle2 className="h-5 w-5" aria-hidden="true" />No patient workflow item currently needs attention.</div>}
    </section>

    {upcoming.length ? <Disclosure className="mt-7 py-5"><summary>Upcoming planned reviews</summary><div className="mt-4 space-y-3">{upcoming.map((patient) => <div key={patient.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-workspace-bg p-4"><p className="flex items-center gap-2 text-sm"><CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" /><span><strong>{patient.givenName}</strong>, {displayDate(patient.nextReviewDate ?? "")}</span></p><Button variant="ghost" onClick={() => onOpenPatient(patient.id)}>Open</Button></div>)}</div></Disclosure> : null}

    <Disclosure className="mt-5 py-5"><summary>Recent activity</summary><div className="mt-4 space-y-4">{state.timeline.filter((event) => patientIds.has(event.patientId)).slice(0, 6).map((event) => <article key={event.id} className="border-l-2 border-primary-light pl-4"><p className="text-xs font-semibold text-primary">{displayDate(event.occurredOn)}</p><p className="mt-1 font-semibold text-heading">{event.title}</p><p className="mt-1 text-sm text-text-secondary">{event.source}</p></article>)}</div></Disclosure>
  </PageContainer>;
}
