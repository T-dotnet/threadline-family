import { BookOpen, Download, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { familySharedReports } from "../domain/family-understanding";
import type { ReviewReport } from "../domain/model";
import { displayDate } from "../domain/longitudinal";
import { downloadReviewPdf } from "../domain/review";
import { currentChapterStart, sentenceLabel, storyDevelopments, type StoryDevelopment } from "../domain/story";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Disclosure } from "../ui/disclosure";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { RecordRow } from "../ui/record-row";
import { EmptyState, SectionHeading } from "../ui/section";
import { RecordFilterField, RecordListControls, RecordSearchField } from "../ui/record-list-controls";
import { RecordText, RecordTimeline } from "../ui/record-timeline";
import { StoryContributionEntry } from "./StoryContributionEntry";
import { EarlierChapters } from "./StoryRecord";
import { GoalExperience } from "./GoalExperience";
import { useDemo } from "./use-demo";

const kinds: Record<StoryDevelopment["kind"], string> = {
  observation: "Observation", strength: "Strength", goal: "Goal update", care: "Care event",
  life: "Service or support activity", shared: "Shared information", review: "Clinical review", measurement: "Measurement",
};

export function FamilyContributionList({ items, label = "Family story contributions", headingLevel = 3, appearance = "timeline", showDetails = true }: { items: StoryDevelopment[]; label?: string; headingLevel?: 3 | 4 | 5; appearance?: "timeline" | "area"; showDetails?: boolean }) {
  return <RecordTimeline label={label} className={appearance === "area" ? "family-understanding-care-list" : undefined}>{items.map((item) => <StoryContributionEntry key={item.id} item={item} headingLevel={headingLevel} appearance={appearance} showDetails={showDetails} />)}</RecordTimeline>;
}

export function FamilyStoryView({ patientId, summaryId, onAddNote, embedded = false, careActivitiesOnly = false, includeHistory = false }: { patientId: string; summaryId: string | null; onAddNote(): void; embedded?: boolean; careActivitiesOnly?: boolean; includeHistory?: boolean }) {
  const { state } = useDemo();
  const [kind, setKind] = useState("all");
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const since = currentChapterStart(state, patientId);
  const developments = storyDevelopments(state, patientId, "family").filter((item) => item.date >= since && (!careActivitiesOnly || item.kind === "care" || item.kind === "life"));
  const term = query.trim().toLocaleLowerCase("en-AU");
  const matching = developments.filter((item) => (kind === "all" || item.kind === kind) && (!term || [kinds[item.kind], item.title, item.detail, sentenceLabel(item.source), displayDate(item.date)].join(" ").toLocaleLowerCase("en-AU").includes(term)));
  const filtered = kind !== "all" || Boolean(term);
  function clear() { setKind("all"); setQuery(""); search.current?.focus(); }
  return <div className={embedded ? "family-story-layout family-embedded-story" : "family-story-layout"}>
    <div className="min-w-0 space-y-8">
      <section aria-labelledby="family-current-chapter">
        <SectionHeading id="family-current-chapter" level={embedded ? 3 : 2}>Current chapter</SectionHeading>
        <p className="mt-2 text-sm leading-6 text-text-secondary">Since {displayDate(since)}. Contributions keep their original dates and sources.</p>
        {careActivitiesOnly ? (developments.length ? <FamilyContributionList items={developments} label="Care events and support activities" headingLevel={embedded ? 4 : 3} appearance={embedded ? "area" : "timeline"} /> : <EmptyState level={embedded ? 4 : 3} className="mt-5" icon={BookOpen} title="No care events or support activities yet" description="Recorded care events and support activities will appear here with their original dates and sources." />) : developments.length ? <>
          <RecordListControls>
            <RecordFilterField label="Browse story contributions" value={kind} onChange={setKind} options={[{ value: "all", label: "All contributions" }, ...Object.entries(kinds).filter(([value]) => developments.some((item) => item.kind === value)).map(([value, label]) => ({ value, label }))]} />
            <RecordSearchField inputRef={search} label="Search contributions" placeholder="Search your family's story" value={query} onChange={setQuery} />
          </RecordListControls>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm text-text-secondary">Showing {matching.length} of {developments.length} contributions.</p>{filtered ? <Button variant="ghost" onClick={clear}>Clear filters</Button> : null}</div>
          {matching.length ? <FamilyContributionList items={matching} headingLevel={embedded ? 4 : 3} /> : <EmptyState level={embedded ? 4 : 3} className="mt-5" icon={Search} title="No matching contributions" description="Try another contribution type or search, or clear the filters to see the current chapter." action={<Button variant="secondary" onClick={clear}>Clear filters</Button>} />}
        </> : <EmptyState level={embedded ? 4 : 3} className="mt-5" icon={BookOpen} title="Your story starts with an update" description="Record something you noticed or something going well. It will appear here with its date and source." action={<Button onClick={onAddNote}>Add a note</Button>} />}
      </section>
      {!embedded ? <>
        <FamilySharedSummaries patientId={patientId} openId={summaryId} />

      </> : null}
      {(!embedded || includeHistory) ? <EarlierChapters state={state} patientId={patientId} audience="family" /> : null}
    </div>
    {!embedded ? <aside aria-label="What matters to your family" className="family-story-support min-w-0"><GoalExperience patientId={patientId} compact appearance="overview" /></aside> : null}
  </div>;
}

export function FamilySharedSummaries({ patientId, openId, headingLevel = 2 }: { patientId: string; openId: string | null; headingLevel?: 2 | 3 }) {
  const { state } = useDemo();
  const selected = useRef<HTMLDetailsElement>(null);
  const reports = familySharedReports(state, patientId);
  useEffect(() => {
    if (openId && reports.some((item) => item.id === openId) && selected.current) {
      selected.current.open = true;
      selected.current.querySelector("summary")?.focus({ preventScroll: true });
      selected.current.scrollIntoView?.({ block: "center" });
    }
  }, [openId]);
  if (!reports.length) return null;
  return <section aria-labelledby="family-shared-summaries"><SectionHeading id="family-shared-summaries" level={headingLevel}>Shared summaries</SectionHeading><p className="mt-2 text-sm leading-6 text-text-secondary">Approved by your care team and shared with your family.</p><div className="mt-4">{reports.map((report) => <Disclosure key={report.id} ref={report.id === openId ? selected : undefined}><summary><RecordRow as="div" density="flush" title={report.title} headingLevel={headingLevel === 3 ? 4 : 3} metadata={<><time dateTime={report.sharedAt ?? report.createdAt}>Shared {displayDate(report.sharedAt ?? report.createdAt)}</time><span aria-hidden="true">·</span><span>Version {report.version}</span><Badge tone="success">Approved</Badge></>} /></summary><FamilySummaryContent report={report} headingLevel={headingLevel === 3 ? 4 : 3} /></Disclosure>)}</div></section>;
}

function ReviewActionEntries({ text }: { text: string }) {
  // Separate only explicit role-prefixed entries, retaining every source character.
  const parts = text.split(/(\r?\n)(?=(?:Family|Clinician):)/i);
  return <div className="family-review-action-entries">{parts.map((part, index) => {
    if (/^\r?\n$/.test(part)) return part;
    const role = part.match(/^((?:Family|Clinician):)([\s\S]*)$/i);
    return <RecordText key={index}>{role ? <><strong>{role[1]}</strong>{role[2]}</> : part}</RecordText>;
  })}</div>;
}

export function FamilySummaryContent({ report, headingLevel = 3, appearance = "default" }: { report: ReviewReport; headingLevel?: 3 | 4; appearance?: "default" | "review" }) {
  const { state } = useDemo();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const narrative = typeof report.content.familyNarrative === "string" && report.content.familyNarrative.trim() ? report.content.familyNarrative : typeof report.content.whatWasDiscussed === "string" ? report.content.whatWasDiscussed : "";
  const actions = typeof report.content.actions === "string" ? report.content.actions : "";
  const next = typeof report.content.familyNextSteps === "string" ? report.content.familyNextSteps : "";
  const Heading = headingLevel === 4 ? "h4" : "h3";
  async function download() {
    if (pending) return;
    setPending(true); setError("");
    try {
      const patient = state.patients.find((item) => item.id === report.patientId)!;
      const approver = state.users.find((item) => item.id === report.approvedBy)?.displayName ?? "Authorised approver";
      await downloadReviewPdf(report, patient, approver);
    } catch { setError("The summary could not be downloaded. Please try again."); }
    finally { setPending(false); }
  }
  const narrativeContent = narrative ? <p className="whitespace-pre-wrap">{narrative}</p> : <p className="text-text-secondary">Download the approved summary to read its full contents.</p>;
  const sections = <>
    {actions ? <section><Heading className="font-semibold text-heading">Agreed actions</Heading><p className="mt-2 whitespace-pre-wrap">{actions}</p></section> : null}
    {next ? <section><Heading className="font-semibold text-heading">What happens next</Heading><p className="mt-2 whitespace-pre-wrap">{next}</p></section> : null}
  </>;
  const downloadAction = <>
    {error ? <p role="alert" className="text-error">{error}</p> : null}
    <Button variant={appearance === "review" ? "mint" : "secondary"} disabled={pending} isLoading={appearance === "review" && pending} onClick={() => void download()}>{!pending || appearance !== "review" ? <Download className="size-4" aria-hidden="true" /> : null}{pending ? "Preparing PDF..." : "Download summary PDF"}</Button>
  </>;
  if (appearance === "review") return <div className="family-review-summary-content">
    <div className="family-review-summary-narrative">{narrativeContent}</div>
    {actions || next ? <LabelValueList columns={2} className="family-review-summary-sections">
      {actions ? <LabelValue label="Agreed actions"><ReviewActionEntries text={actions} /></LabelValue> : null}
      {next ? <LabelValue label="What happens next"><span className="whitespace-pre-wrap">{next}</span></LabelValue> : null}
    </LabelValueList> : null}
    <footer className="family-review-summary-footer">{downloadAction}</footer>
  </div>;
  return <div className="mt-5 max-w-prose space-y-5 text-sm leading-7">{narrativeContent}{sections}{downloadAction}</div>;
}
