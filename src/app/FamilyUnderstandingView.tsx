import { FamilyPictureAction } from "../ui/family";
import { ArrowRight, BookOpen, Clock3, MessageSquarePlus, NotebookPen, Plus, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import { FamilyContextPanel } from "../ui/family/context-panel";
import { FamilySurface, FamilySectionLabel as Label } from "../ui/family/surface";
import { familyUnderstanding } from "../domain/family-understanding";
import { displayDate } from "../domain/longitudinal";
import { currentChapterStart, sentenceLabel, storyDevelopments } from "../domain/story";
import { Button } from "../ui/button";
import { EmptyState, SectionHeading } from "../ui/section";
import { Disclosure } from "../ui/disclosure";
import { FamilyStoryView, FamilyContributionList } from "./FamilyStoryView";
import "../family-understanding.css";
import { useDemo } from "./use-demo";


// Decorative rings match the authorised Navigator ValueCard at 1c04a266.
function ValueCardRings() {
  return <svg className="family-understanding-value-rings" width="240" height="240" aria-hidden="true"><circle cx="120" cy="120" r="48" /><circle cx="120" cy="120" r="82" /><circle cx="120" cy="120" r="116" /></svg>;
}

export function FamilyPicture({ patientId, onOpenSummary, onAddNote, compact = false, action = "summary" }: { patientId: string; onOpenSummary(): void; onAddNote(): void; compact?: boolean; action?: "summary" | "add-note" }) {
  const { state } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId)!;
  const picture = familyUnderstanding(state, patientId);
  const showSummary = action === "summary" && Boolean(picture.report);
  const ActionIcon = showSummary ? BookOpen : action === "add-note" ? Plus : MessageSquarePlus;
  return <FamilyContextPanel variant="picture" compact={compact} label="The picture so far" aria-label="The picture so far"
    source={picture.report ? <><ShieldCheck aria-hidden="true" />Family summary shared {displayDate(picture.report.sharedAt ?? picture.report.createdAt)}</> : <><NotebookPen aria-hidden="true" />Built from what your family shares</>}
    action={<FamilyPictureAction icon={ActionIcon} label={showSummary ? "Your summary" : action === "add-note" ? "Add to the picture" : "Add a note"} description={showSummary ? "Read shared summary" : action === "add-note" ? "Share something you’ve noticed" : "Something you noticed"} showArrow={action === "summary"} onClick={showSummary ? onOpenSummary : onAddNote} />}>
    {picture.narrative ? `"${picture.narrative}"` : `Everyday observations and things going well help build ${patient.givenName}'s story. Add what matters to your family, at your own pace.`}
  </FamilyContextPanel>;
}

export function FamilyUnderstandingMeta({ patientId }: { patientId: string }) {
  const { state } = useDemo();
  const { updatedAt } = familyUnderstanding(state, patientId);
  return <span className="family-page-meta">{updatedAt ? <span><Clock3 aria-hidden="true" />Updated {displayDate(updatedAt)}</span> : null}<span><NotebookPen aria-hidden="true" />Family notes and shared summaries</span></span>;
}

export function FamilyUnderstandingView({ patientId, onOpenSummary, onAddNote, onAddStrength = onAddNote, onOpenPriorities }: { patientId: string; summaryId?: string | null; onOpenSummary(): void; onAddNote(): void; onAddStrength?(): void; onOpenStory?(): void; onOpenPriorities(): void; onOpenResources?(): void }) {
  const { state } = useDemo();
  const patient = state.patients.find((item) => item.id === patientId)!;
  const picture = familyUnderstanding(state, patientId);
  const strengths = picture.strengths.slice(0, 3);
  const observationTitles = new Map(picture.observations.slice(0, 3).map((item) => [`observation-${item.id}`, sentenceLabel(item.category) || "Everyday observation"]));
  const since = currentChapterStart(state, patientId);
  const developments = storyDevelopments(state, patientId, "family")
    .filter((item) => observationTitles.has(item.id) || ((item.kind === "care" || item.kind === "life") && item.date >= since))
    .slice(0, 3)
    .map((item) => ({ ...item, title: observationTitles.get(item.id) ?? item.title }));
  const [historyOpen, setHistoryOpen] = useState(false);
  const history = useRef<HTMLDetailsElement>(null);
  const updates = useRef<HTMLElement>(null);
  function openUpdates() { setHistoryOpen(true); requestAnimationFrame(() => { history.current?.scrollIntoView?.({ block: "start" }); history.current?.querySelector("summary")?.focus(); }); }
  const images = ["strength-creativity.jpg", "strength-rhythm.jpeg", "strength-flow.jpeg"];
  return <div className="family-understanding">
    <FamilyPicture patientId={patientId} onOpenSummary={onOpenSummary} onAddNote={onAddNote} action="add-note" />
    <section className="family-editorial-section" aria-labelledby="family-strengths-title"><Label>What's going well</Label><SectionHeading id="family-strengths-title">Strengths to build on.</SectionHeading><p className="family-section-description">The moments, interests and qualities your family has noticed in {patient.givenName}.</p>
      <div className="family-strength-grid">
        {strengths.map((item, index) => <FamilySurface as="article" padding="inherit" className="family-strength-card" key={item.id}><img src={`/images/family/${images[index]}`} alt="" loading="lazy" /><div><h3>{item.reflection}</h3><Label>{item.category === "strength" ? "Something going well" : sentenceLabel(item.category)}</Label><p className="family-record-source">Your family · <time dateTime={item.observedOn}>{displayDate(item.observedOn)}</time></p><Button presentation="strength-link" variant="ghost" onClick={openUpdates}>Explore in story<ArrowRight className="size-4" aria-hidden="true" /></Button></div></FamilySurface>)}
        {strengths.length < 3 ? <FamilySurface as="article" tone="mint" padding="inherit" className="family-strength-card family-strength-add-card">
          <Button presentation="strength-add" variant="ghost" className="family-strength-add-action" aria-label="Add a strength" aria-haspopup="dialog" onClick={onAddStrength}>
            <span className="family-picture-action-icon"><Plus aria-hidden="true" /></span>
            <span className="family-strength-add-title">Add a strength</span>
            <small>Share an interest, a moment or something going well.</small>
          </Button>
        </FamilySurface> : null}
      </div>
    </section>
    <section ref={updates} id="family-understanding-updates" tabIndex={-1} className="family-editorial-section family-story-records-section" aria-labelledby="family-noticing-title"><Label>What you're seeing</Label><SectionHeading id="family-noticing-title">Areas affecting {patient.givenName}'s day.</SectionHeading><p className="family-section-description">Everyday observations from your family, alongside recorded care events and support activities. Each keeps its original date and source.</p>
      {developments.length ? <FamilyContributionList items={developments} label="Observations, care events and support activities" appearance="area" showDetails={false} /> : <FamilySurface padding="inherit" className="family-understanding-empty"><EmptyState icon={NotebookPen} title="Nothing recorded yet." description="Add an everyday moment or something you would like to discuss. Observations, care events and support activities stay with their dates and sources." action={<Button variant="ghost" onClick={onAddNote}>Add an observation<ArrowRight className="size-4" aria-hidden="true" /></Button>} /></FamilySurface>}
    <Disclosure className="border-t-0" ref={history} open={historyOpen} onToggle={(event) => setHistoryOpen(event.currentTarget.open)}><summary>Browse all story entries</summary>{historyOpen ? <div className="pt-5"><FamilyStoryView patientId={patientId} summaryId={null} onAddNote={onAddNote} embedded includeHistory /></div> : null}</Disclosure>
    </section>

    <div className="family-values-grid"><FamilySurface tone="mint" padding="inherit"><ValueCardRings /><h3>Your words stay visible</h3><p>Your observations stay in your family's own words, with the original date and source alongside each contribution.</p></FamilySurface><FamilySurface padding="inherit"><ValueCardRings /><h3>Clear about what is shared</h3><p>Care-team summaries appear here when they have been approved and shared with your family. They stay distinct from your own observations.</p></FamilySurface></div>
    <footer className="family-page-footer"><p>Start with what matters to your family.</p><Button onClick={onOpenPriorities}>See your priorities<ArrowRight className="size-4" aria-hidden="true" /></Button></footer>
  </div>;
}
