import { DividerList, EmptyState, PageContainer, PageHeader } from "../ui/section";
import { CalendarDays, CheckCircle2, CircleAlert } from "lucide-react";
import { isOpenRequest } from "../domain/collection";
import { displayDate } from "../domain/longitudinal";
import { authoritativeNextReviewDate, clinicianPrimaryAction, duePhysicalChecks } from "../domain/thread-chapters";
import { Button, ButtonLink } from "../ui/button";
import { Badge } from "../ui/badge";
import { useDemo } from "./use-demo";
import type { OpenPatient } from "./app-navigation";

type WorkItem = { patientId: string; name: string; reasons: string[]; action: string | null; intent: "review" | "evidence" | "overview"; date: string };

export function ThreadlineClinicianHome({ onOpenPatient }: { onOpenPatient: OpenPatient }) {
  const { state, store, user } = useDemo();
  if (!user) return null;
  const patients = store.accessiblePatients(state, user);
  const today = new Date().toISOString().slice(0, 10);
  const items = patients.map((patient): WorkItem => {
    const reasons: string[] = [];
    const review = state.reviewInstances.find((item) => item.patientId === patient.id && ["preparing", "in_progress", "draft_completed"].includes(item.status));
    if (review) reasons.push("Review in progress");
    const requests = state.measurementRequests.filter((item) => item.patientId === patient.id && isOpenRequest(item));
    if (requests.some((item) => item.status === "overdue")) reasons.push("Questionnaire overdue");
    if (duePhysicalChecks(state, patient.id, today).length) reasons.push("Physical check due");
    const shared = state.receivedThreadItems.filter((item) => item.patientId === patient.id && item.currentStatus !== "withdrawn" && item.clinicalStatus !== "clinician_confirmed").length;
    if (shared) reasons.push(`${shared} shared item${shared === 1 ? "" : "s"} to review`);
    const action = clinicianPrimaryAction(state, patient.id);
    return { patientId: patient.id, name: patient.givenName, reasons, action: action?.label ?? null, intent: action?.kind === "review" ? "review" : action?.kind === "shared" ? "evidence" : "overview", date: authoritativeNextReviewDate(patient) ?? "9999-12-31" };
  });
  const ready = items.filter((item) => item.reasons.length).sort(order).slice(0, 7);
  const waiting = items.filter((item) => !item.reasons.length && state.measurementRequests.some((request) => request.patientId === item.patientId && isOpenRequest(request))).sort(order).slice(0, 7);
  const coming = items.filter((item) => item.date !== "9999-12-31" && item.date >= today).sort(order).slice(0, 3);
  return <PageContainer><PageHeader context="Clinician home" title={`Good morning, ${user.givenName || user.displayName.split(" ")[0]}`} description="Understand how they are doing. Know what comes next." />
    {!ready.length && !waiting.length ? <EmptyState className="mt-6" icon={CheckCircle2} title="Nothing needs you right now" description="Open a client record to add an observation, collect evidence or prepare a review." action={<ButtonLink href="#/clients" variant="brand">View clients</ButtonLink>} /> : null}
    <WorkGroup title="Ready" items={ready} onOpen={onOpenPatient} filledFirst />
    <WorkGroup title="Waiting on others" items={waiting} onOpen={onOpenPatient} />
    <section className="mt-6"><div className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary" /><h2 className="font-serif text-2xl text-heading">Coming up</h2></div>{coming.length ? <DividerList className="mt-3  border-y border-divider">{coming.map((item) => <div key={item.patientId} className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-semibold text-heading">{item.name}</p><p className="mt-1 text-sm text-text-secondary">{displayDate(item.date)}</p></div><Button variant="ghost" onClick={() => onOpenPatient(item.patientId)}>Open record</Button></div>)}</DividerList> : <EmptyState compact className="mt-3" icon={CalendarDays} title="No planned reviews yet" description="Reviews with a recorded date will appear here. Open a client record to prepare their next review." action={<ButtonLink href="#/clients">Browse clients</ButtonLink>} />}</section>
    <p className="mt-8 text-xs text-text-secondary">This worklist shows scheduling and workflow facts. It does not assign clinical priority.</p>
  </PageContainer>;
}

function WorkGroup({ title, items, onOpen, filledFirst = false }: { title: string; items: WorkItem[]; onOpen: OpenPatient; filledFirst?: boolean }) {
  if (!items.length) return null;
  return <section className="mt-6"><div className="flex items-center gap-2"><CircleAlert className="h-5 w-5 text-warning" /><h2 className="font-serif text-2xl text-heading">{title}</h2></div><DividerList className="mt-3  border-y border-divider">{items.map((item, index) => <div key={item.patientId} className="flex flex-wrap items-center justify-between gap-4 py-4"><div><h3 className="font-semibold text-heading">{item.name}</h3><p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-text-secondary">{item.reasons.slice(0, 2).map((reason) => <Badge key={reason} tone={reason === "Review in progress" ? "info" : "warning"}>{reason}</Badge>)}{item.reasons.length > 2 ? <span>{` +${item.reasons.length - 2} more`}</span> : null}</p></div><Button variant={filledFirst && index === 0 ? "brand" : "ghost"} onClick={() => onOpen(item.patientId, item.intent)}>{item.action ?? "Open record"}</Button></div>)}</DividerList></section>;
}

function order(left: WorkItem, right: WorkItem) { return left.date.localeCompare(right.date) || left.name.localeCompare(right.name); }
