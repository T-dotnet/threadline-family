import { Modal, ModalActions } from "../ui/modal";
import { Disclosure } from "../ui/disclosure";
import { Activity, AlertCircle, BookOpen, CheckCircle2, ChevronRight, MessageSquarePlus, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { collectionReadiness, isOpenRequest } from "../domain/collection";
import { displayDate } from "../domain/longitudinal";
import {
  currentChapterStart,
  currentTreatmentSummary,
  earlierStoryChapters,
  familyVisibleActions,
  familyVisibleRequests,
  sentenceLabel,
  storyDevelopments,
  storyMeasurementComparisons,
  type StoryAudience,
  type StoryChapter,
  type StoryDevelopment,
} from "../domain/story";
import { threadContributions, threadSummary } from "../domain/thread-experience";
import { storyContributorSummary } from "../domain/story-contributors";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, Section, SectionContent, SectionHeader } from "../ui/section";
import { EvidenceInfo } from "../ui/evidence-info";
import { Input, Textarea, Select } from "../ui/input";
import { RecordFilterField, RecordListControls, RecordSearchField } from "../ui/record-list-controls";
import { RecordTimeline } from "../ui/record-timeline";
import { StoryContributionEntry } from "./StoryContributionEntry";
import { ThreadLine } from "../ui/thread-line";
import { useDemo } from "./use-demo";
import { StoryContributorsDialog } from "./StoryContributorsDialog";
import { useTransientDraft } from "./use-transient-draft";

export function ClinicianNowChapter({ patientId, onOpenEvidence, onStartReview }: { patientId: string; onOpenEvidence(): void; onStartReview(): void }) {
  const { state } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId)!;
  const since = currentChapterStart(state, patientId);
  const comparisons = storyMeasurementComparisons(state, patientId);
  const developments = storyDevelopments(state, patientId, "clinician").filter((item) => item.date >= since);
  const goals = state.personalisedGoals.filter((item) => item.patientId === patientId && item.status === "active");
  const latestPhysical = state.physicalHealthMeasurements.filter((item) => item.patientId === patientId && (item.recordStatus ?? "active") === "active").sort((left, right) => right.observedOn.localeCompare(left.observedOn))[0];
  const latestTolerability = state.tolerabilityObservations.filter((item) => item.patientId === patientId).sort((left, right) => right.observedOn.localeCompare(left.observedOn))[0];
  const attention = clinicianAttention(state, patientId);
  const life = developments.filter((item) => ["observation", "strength", "life"].includes(item.kind));
  const changes = developments.filter((item) => ["care", "goal", "measurement", "shared"].includes(item.kind));
  const treatment = currentTreatmentSummary(state, patientId);
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="font-serif text-3xl text-heading">Now</h2><p className="mt-1 text-sm text-text-secondary">Since the review on {displayDate(since)}.</p></div>
      <Button onClick={onStartReview}>Start or continue review</Button>
    </div>

    <Section>
      <SectionHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-serif text-2xl text-heading">How is {patient.givenName} doing?</h3><p className="mt-1 text-sm text-text-secondary">Latest results are shown beside the previous compatible result for the same instrument, informant and rater.</p></div><Activity className="h-5 w-5 text-primary" aria-hidden="true" /></div></SectionHeader>
      <SectionContent>
        <MeasurementComparisonTable comparisons={comparisons} />
        {treatment !== "No current medication recorded" || latestPhysical || latestTolerability ? <div className="mt-5 grid gap-3 md:grid-cols-3">{treatment !== "No current medication recorded" ? <StoryFact label="Treatment now" value={treatment} /> : null}{latestPhysical ? <StoryFact label="Physical health" value={`Recorded ${displayDate(latestPhysical.observedOn)}`} /> : null}{latestTolerability ? <StoryFact label="Tolerability" value={`${latestTolerability.symptom}, ${latestTolerability.severity.replaceAll("_", " ")} on ${displayDate(latestTolerability.observedOn)}`} /> : null}</div> : null}
        <div className="mt-4 flex flex-wrap items-center gap-3"><Button variant="secondary" onClick={onOpenEvidence}>Show trajectories and source evidence</Button><EvidenceInfo explanationKey="uc-05-parent-and-teacher-comparisons" /></div>
      </SectionContent>
    </Section>

    <div className="grid gap-6 lg:grid-cols-2">
      {changes.length ? <QuestionCard title="What has changed?">
        <DevelopmentList items={changes.slice(0, 5)} />
      </QuestionCard> : null}
      <QuestionCard title="What needs attention?" empty="Nothing currently needs attention.">
        {attention.length ? <ul className="space-y-3">{attention.slice(0, 6).map((item) => <li key={item.id} className="flex gap-3 rounded-xl bg-warning-light p-3 text-sm text-warning"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span><strong className="block">{item.title}</strong>{item.detail}</span></li>)}</ul> : null}
      </QuestionCard>
      <QuestionCard title="What are we working towards?" empty="No active goals have been recorded.">
        {goals.length ? <ul className="space-y-3">{goals.map((goal) => { const latest = state.goalProgress.filter((item) => item.goalId === goal.id).sort((left, right) => right.observedOn.localeCompare(left.observedOn))[0]; return <li key={goal.id} className="divider-row py-4"><p className="font-semibold text-heading">{goal.title}</p><p className="mt-1 text-sm text-text-secondary">{latest ? `${latest.note || "Progress recorded"} on ${displayDate(latest.observedOn)}` : goal.description || "No progress update yet"}</p></li>; })}</ul> : null}
      </QuestionCard>
      {life.length ? <QuestionCard title={`What is happening in ${patient.givenName}'s life?`}><DevelopmentList items={life.slice(0, 5)} /></QuestionCard> : null}
    </div>
    <p className="rounded-xl bg-workspace-bg p-4 text-xs text-text-secondary">Threadline arranges source-linked facts without interpreting them. It does not diagnose, attribute changes to treatment or recommend care.</p>
  </div>;
}

export function CurrentStoryChapter({ patientId, emptyAction }: { patientId: string; emptyAction?: ReactNode }) {
  const { state } = useDemo();
  const [kind, setKind] = useState("all");
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const [contributorsOpen, setContributorsOpen] = useState(false);
  const contributorsTrigger = useRef<HTMLButtonElement>(null);
  const since = currentChapterStart(state, patientId);
  const developments = storyDevelopments(state, patientId, "clinician").filter((item) => item.date >= since);
  const term = query.trim().toLocaleLowerCase("en-AU");
  const contributors = storyContributorSummary(state, patientId, developments);
  const matching = developments.filter((item) => (kind === "all" || item.kind === kind) && (!term || [developmentKinds[item.kind], item.title, item.detail, sentenceLabel(item.source || "Recorded in Threadline"), displayDate(item.date), item.date].join(" ").toLocaleLowerCase("en-AU").includes(term)));
  const filtered = kind !== "all" || Boolean(term);
  function clearFilters() { setKind("all"); setQuery(""); search.current?.focus(); }

  return <section aria-labelledby="current-story-heading" className="min-w-0">
    <header><div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2"><h2 id="current-story-heading" className="font-serif text-2xl text-heading">Current chapter</h2>{developments.length ? <Button ref={contributorsTrigger} variant="ghost" className="px-0 py-0 hover:bg-transparent" aria-haspopup="dialog" onClick={() => setContributorsOpen(true)}><Badge tone="info">{contributors.count ? <>{contributors.count}{contributors.hasUnattributed ? " identified" : ""} contributor{contributors.count === 1 ? "" : "s"}</> : "Contributors"}</Badge></Button> : null}</div><p className="mt-2 text-sm text-text-secondary">Since {displayDate(since)}. Contributions keep their dates and sources.</p></header>
    {developments.length ? <>
      <RecordListControls>
        <RecordFilterField label="Browse story contributions" value={kind} onChange={setKind} options={[{ value: "all", label: "All contributions" }, ...Object.entries(developmentKinds).map(([value, label]) => ({ value, label }))]} />
        <RecordSearchField inputRef={search} label="Search contributions" placeholder="Search type, title, detail or source" value={query} onChange={setQuery} />
      </RecordListControls>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status" className="text-sm text-text-secondary">Showing {matching.length} of {developments.length} contributions{term ? ` for “${query.trim()}”` : ""}.</p>
        {filtered ? <Button variant="ghost" onClick={clearFilters}>Clear filters</Button> : null}
      </div>
      {matching.length ? <DevelopmentList items={matching} /> : <EmptyState className="mt-5" icon={Search} title="No matching contributions" description="Try another contribution type or search, or clear the filters to see the current chapter." action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>} />}
    </> : <EmptyState className="mt-5" icon={BookOpen} title="No contributions in this chapter yet" description="Start with an observation, a strength or a care event. Contributions build this chapter with their original dates and sources." action={emptyAction} />}
    {contributorsOpen ? <StoryContributorsDialog patientId={patientId} developments={developments} since={since} returnFocusRef={contributorsTrigger} onClose={() => setContributorsOpen(false)} /> : null}
  </section>;
}

export function FamilyStory({ patientId, onOpenCheckIn, onOpenSharing, embedded = false, showNoteEntry = true }: { patientId: string; onOpenCheckIn(): void; onOpenSharing(): void; embedded?: boolean; showNoteEntry?: boolean }) {
  const Heading = embedded ? "h2" : "h1";
  const { state } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId)!;
  const requests = familyVisibleRequests(state.measurementRequests, patientId);
  const actions = familyVisibleActions(state.actions, patientId);
  const since = currentChapterStart(state, patientId);
  const developments = storyDevelopments(state, patientId, "family").filter((item) => item.date >= since);
  const noticed = developments.filter((item) => ["observation", "strength", "life", "shared", "care"].includes(item.kind));
  const goals = state.personalisedGoals.filter((item) => item.patientId === patientId && item.status === "active");
  const contributions = useMemo(() => threadContributions(state, patientId), [state, patientId]);
  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><Heading className="font-serif text-3xl text-heading">{patient.givenName}'s story</Heading><p className="mt-2 text-text-secondary">What is happening now, what matters to your family, and what came before.</p></div><Button variant="ghost" onClick={onOpenSharing}>Sharing</Button></div>
    <Section className="py-5"><ThreadLine contributions={contributions} size="strip" /><p className="mt-2 text-sm font-semibold text-heading">{threadSummary(contributions)}</p></Section>
    <FamilyTasks requests={requests} actions={actions} childName={patient.givenName} onOpen={onOpenCheckIn} />
    {showNoteEntry ? <FamilyObservationForm patientId={patientId} childName={patient.givenName} /> : null}
    <section aria-labelledby="family-now-heading"><h2 id="family-now-heading" className="font-serif text-3xl text-heading">{patient.mode === "clinician_connected" ? `Since your last appointment on ${displayDate(since)}` : "Since you started"}</h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <QuestionCard title="What are we working towards?" empty="No active goals yet.">
          {goals.length ? <ul className="space-y-3">{goals.map((goal) => <li key={goal.id} className="divider-row py-4"><p className="font-semibold text-heading">{goal.title}</p><p className="mt-1 text-sm text-text-secondary">{goal.description || "Add a progress note when something changes."}</p></li>)}</ul> : null}
        </QuestionCard>
        <QuestionCard title="What you have noticed" empty="Nothing yet. Notes you add appear here.">{noticed.length ? <DevelopmentList items={noticed.slice(0, 6)} /> : null}</QuestionCard>
      </div>
    </section>
    <EarlierChapters state={state} patientId={patientId} audience="family" />
    <p className="rounded-xl border border-warning/20 bg-warning-light p-4 text-sm text-warning">Threadline is not an emergency service and information entered here is not continuously monitored. Contact your treating clinician or GP if you have concerns, or call 000 in an emergency.</p>
  </div>;
}

export function EarlierChapters({ state, patientId, audience, headingLevel = 2 }: { state: ReturnType<typeof useDemo>["state"]; patientId: string; audience: StoryAudience; headingLevel?: 2 | 3 }) {
  const chapters = earlierStoryChapters(state, patientId, audience);
  if (!chapters.length) return null;
  const cutoff = new Date(); cutoff.setFullYear(cutoff.getFullYear() - 1);
  const cutoffKey = cutoff.toISOString().slice(0, 7);
  const recent = chapters.filter((chapter) => chapter.key >= cutoffKey);
  const older = chapters.filter((chapter) => chapter.key < cutoffKey);
  const years = new Map<string, StoryChapter[]>();
  for (const chapter of older) years.set(chapter.year, [...(years.get(chapter.year) ?? []), chapter]);
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return <section aria-labelledby={`${audience}-earlier-heading`}><Heading id={`${audience}-earlier-heading`} className="family-story-section-heading font-serif text-2xl text-heading">Earlier chapters</Heading><div className="mt-4 space-y-3">{recent.map((chapter) => <Chapter key={chapter.key} chapter={chapter} headingLevel={headingLevel === 3 ? 4 : 3} />)}{[...years.entries()].sort(([left], [right]) => right.localeCompare(left)).map(([year, entries]) => <Disclosure key={year} className="py-4"><summary>{year}<span className="ml-2 text-sm font-normal text-text-secondary">{entries.length} chapter{entries.length === 1 ? "" : "s"}</span></summary><div className="mt-3 space-y-3">{entries.map((chapter) => <Chapter key={chapter.key} chapter={chapter} nested headingLevel={headingLevel === 3 ? 4 : 3} />)}</div></Disclosure>)}</div></section>;
}

export type FamilyObservationKind = "observation" | "strength";

export function FamilyObservationForm({ patientId, childName, embedded = false, open: controlledOpen, onOpenChange, onBusyChange, presentation = "inline", initialKind = "observation" }: { patientId: string; childName: string; embedded?: boolean; open?: boolean; onOpenChange?(open: boolean): void; onBusyChange?(busy: boolean): void; presentation?: "inline" | "modal"; initialKind?: FamilyObservationKind }) {
  const { recordObservation, recordStrength, user } = useDemo();
  const formId = useId();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => { onBusyChange?.(pending); return () => onBusyChange?.(false); }, [pending, onBusyChange]);
  const saving = useRef(false);
  const today = new Date();
  const localDate = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  const draft = useTransientDraft({
    ownerId: user?.id ?? "family", draftKey: `note:${patientId}`,
    initialValue: { text: "", kind: initialKind as string, date: localDate },
    isDirty: (value) => Boolean(value.text || value.kind !== initialKind || value.date !== localDate),
    busy: pending, discardMessage: "Discard your unsaved note?",
  });
  const Container = embedded || presentation === "modal" ? "div" : Section;
  function closeNote() { draft.clear(); setError(""); setOpen(false); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const kind = String(data.get("kind"));
    const text = String(data.get("text")).trim();
    const date = String(data.get("date"));
    if (!text) return;
    saving.current = true; setPending(true); setError(""); setNotice("");
    try {
      if (kind === "strength") await recordStrength({ patientId, category: "strength", reflection: text, observedOn: date, informant: "parent" });
      else await recordObservation({ patientId, category: "everyday", observationDate: date, observation: text, informant: "parent" });
      draft.clear(); form.reset(); setOpen(false); setNotice(`Added to ${childName}'s Thread.`);
    } catch {
      setError("Your note could not be added. Your text is still here. Please try again.");
    } finally {
      saving.current = false; setPending(false);
    }
  }
  if (!open) return <div>{notice ? <p role="status" className="mb-3 rounded-xl bg-success-light p-3 text-sm text-success">{notice}</p> : null}{controlledOpen === undefined ? <Button className="w-full sm:w-auto" variant="secondary" onClick={() => { setError(""); setOpen(true); }}><MessageSquarePlus className="h-4 w-4" aria-hidden="true" />Add a note</Button> : null}</div>;
  const form = <Container>{!embedded && presentation !== "modal" ? <SectionHeader heading={<>Add to {childName}'s Thread</>}></SectionHeader> : null}<SectionContent variant={embedded ? "flush" : "section"}><form id={formId} className="form-field" onSubmit={(event) => void submit(event)} aria-busy={pending}><fieldset disabled={pending} className="min-w-0 space-y-4"><label className="block text-sm font-semibold">What did you notice?<Textarea name="text" className="mt-2" autoFocus={presentation !== "modal"} required value={draft.value.text} onChange={(event) => draft.setValue({ ...draft.value, text: event.target.value })} /></label><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Type<Select name="kind" className="mt-2" value={draft.value.kind} onChange={(event) => draft.setValue({ ...draft.value, kind: event.target.value })}><option value="observation">Something we noticed</option><option value="strength">Something going well</option></Select></label><label className="text-sm font-semibold">Date<Input name="date" type="date" className="mt-2" value={draft.value.date} onChange={(event) => draft.setValue({ ...draft.value, date: event.target.value })} required /></label></div>{draft.dirty ? <p className="text-sm text-text-secondary">Your unsaved note stays here while you move between pages. Save it before reloading or closing Threadline.</p> : null}{error ? <p role="alert" className="text-sm leading-6 text-error">{error}</p> : null}<ModalActions busy={pending} onCancel={presentation !== "modal" ? () => draft.requestDiscard(() => { setError(""); setOpen(false); }) : undefined}><Button type="submit" form={formId} disabled={pending}>{pending ? "Adding note..." : `Add to ${childName}'s Thread`}</Button></ModalActions></fieldset></form></SectionContent></Container>;
  return presentation === "modal" ? <Modal title="Add to the picture" description="Share something you noticed or something going well." busy={pending} dirty={draft.dirty} onClose={closeNote}>{form}</Modal> : form;
}

function MeasurementComparisonTable({ comparisons }: { comparisons: ReturnType<typeof storyMeasurementComparisons> }) {
  if (!comparisons.length) return <EmptyState compact className="border-t-0" icon={Activity} title="No scored measurements yet" description="Completed results will appear here. Missing and incomplete questionnaires are not shown as results." />;
  return <div className="overflow-x-auto"><table className="w-full min-w-[42rem] text-left text-sm"><caption className="sr-only">Latest and previous compatible measurement results</caption><thead><tr className="border-b border-divider text-xs text-text-secondary"><th className="pb-2 pr-4">Measure</th><th className="pb-2 pr-4">Person reporting</th><th className="pb-2 pr-4">Latest</th><th className="pb-2">Previous comparable</th></tr></thead><tbody>{comparisons.slice(0, 8).map((item) => <tr key={item.key} className="border-b border-divider last:border-0"><td className="py-3 pr-4"><span className="font-semibold text-heading">{item.domain}</span><span className="block text-xs text-text-secondary">{item.instrumentName}</span></td><td className="py-3 pr-4 capitalize">{item.rater}</td><td className="py-3 pr-4"><strong className="text-heading">{item.latest.value.toFixed(2)}</strong><span className="block text-xs text-text-secondary">{displayDate(item.latest.date)}</span></td><td className="py-3">{item.previous ? <><strong className="text-heading">{item.previous.value.toFixed(2)}</strong><span className="block text-xs text-text-secondary">{displayDate(item.previous.date)}</span></> : <span className="text-text-secondary">No earlier compatible result</span>}</td></tr>)}</tbody></table></div>;
}

function FamilyTasks({ requests, actions, childName, onOpen }: { requests: ReturnType<typeof familyVisibleRequests>; actions: ReturnType<typeof familyVisibleActions>; childName: string; onOpen(): void }) {
  const request = requests[0];
  if (!request && !actions.length) return <EmptyState icon={CheckCircle2} title="Nothing to do today" description="New questionnaires and tasks will appear here. You can still add an observation or a note when something changes." />;
  if (request) return <Section className=""><SectionContent className=""><p className="text-xs font-semibold uppercase tracking-label text-heading">Due now</p><h2 className="mt-2 font-serif text-2xl text-heading">{request.status === "in_progress" ? "Continue" : "Complete"} {request.displayName}</h2><p className="mt-2 text-sm text-text-secondary">Your answers stay separate from teacher contributions. {request.dueLabel}.</p><Button className="mt-4" onClick={onOpen}>{request.status === "in_progress" ? "Resume questionnaire" : "Start questionnaire"}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Button></SectionContent></Section>;
  return <Section><SectionContent className=""><p className="text-xs font-semibold uppercase tracking-label text-heading">Due now</p><h2 className="mt-2 font-serif text-2xl text-heading">{actions[0].title}</h2><p className="mt-2 text-sm text-text-secondary">{actions[0].detail}</p><Button className="mt-4" onClick={onOpen}>Open {childName}'s record</Button></SectionContent></Section>;
}

function QuestionCard({ title, empty, children }: { title: string; empty?: string; children?: ReactNode }) {
  const hasChildren = Array.isArray(children) ? children.some(Boolean) : Boolean(children);
  return <Section><SectionHeader><h3 className="font-serif text-2xl text-heading">{title}</h3></SectionHeader><SectionContent>{hasChildren ? children : <EmptyState compact level={4} className="border-t-0 py-0" title={empty ?? "Nothing recorded yet"} description="New entries will appear here with their dates and sources." />}</SectionContent></Section>;
}

const developmentKinds: Record<StoryDevelopment["kind"], string> = {
  care: "Care event", measurement: "Measurement", observation: "Observation", strength: "Strength",
  goal: "Goal update", life: "Service or support activity", shared: "Shared information", review: "Clinical review",
};

function DevelopmentList({ items, headingLevel = 3 }: { items: StoryDevelopment[]; headingLevel?: 3 | 4 | 5 }) {
  if (!items.length) return null;
  return <RecordTimeline label="Story contributions">{items.map((item) => <StoryContributionEntry key={item.id} item={item} headingLevel={headingLevel} />)}</RecordTimeline>;
}

function Chapter({ chapter, nested = false, headingLevel = 3 }: { chapter: StoryChapter; nested?: boolean; headingLevel?: 3 | 4 | 5 }) {
  return <Disclosure className={nested ? "rounded-xl bg-workspace-bg p-3" : "divider-row py-4"}><summary>{chapter.label}<span className="ml-2 text-sm font-normal text-text-secondary">{chapter.items.length} development{chapter.items.length === 1 ? "" : "s"}</span></summary><div className="mt-3"><DevelopmentList items={chapter.items} headingLevel={headingLevel} /></div></Disclosure>;
}

function StoryFact({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-workspace-bg p-4"><p className="text-xs font-semibold text-text-secondary">{label}</p><p className="mt-1 text-sm font-semibold text-heading">{value}</p></div>;
}

function clinicianAttention(state: ReturnType<typeof useDemo>["state"], patientId: string) {
  const requests = state.measurementRequests.filter((item) => item.patientId === patientId && isOpenRequest(item));
  const readiness = collectionReadiness(state.measurementRequests.filter((item) => item.patientId === patientId));
  const actions = state.actions.filter((item) => item.patientId === patientId && item.audience === "clinician" && item.status === "open").map((item) => ({ id: `action-${item.id}`, title: item.title, detail: item.dueLabel }));
  const requestItems = requests.filter((item) => item.status === "overdue" || item.status === "in_progress").map((item) => ({ id: `request-${item.id}`, title: `${item.displayName}, ${sentenceLabel(item.respondent)}`, detail: item.status === "overdue" ? overdueDetail(item.dueLabel) : `Started, not finished. ${item.dueLabel}` }));
  const missing = readiness.missingInformants.map((informant) => ({ id: `missing-${informant}`, title: `${sentenceLabel(informant)} contribution is not complete`, detail: "Missing information is not treated as zero." }));
  const awaiting = state.evidenceImportItems.filter((item) => item.patientId === patientId && item.relevanceStatus === "not_reviewed");
  return [...actions, ...requestItems, ...missing, ...(awaiting.length ? [{ id: "awaiting-history", title: "Shared history is awaiting review", detail: `${awaiting.length} item${awaiting.length === 1 ? "" : "s"} remain family-provided history.` }] : [])];
}

function overdueDetail(dueLabel: string): string {
  const label = dueLabel.trim();
  if (!label || /^overdue[.!]?$/i.test(label)) return "Overdue.";
  return /^overdue\b/i.test(label) ? `${label.replace(/[.!]+$/, "")}.` : `Overdue. ${label}`;
}
