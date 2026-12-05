import { InlineDisclosure } from "../ui/inline-disclosure";
import { LabelValue, LabelValueList } from "../ui/label-value";
import type { EvidenceImportItem, StoredEvidenceImport } from "../domain/model";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Disclosure } from "../ui/disclosure";
import { Textarea } from "../ui/input";
import { RecordHeading, RecordMetadata, RecordText } from "../ui/record-timeline";
import { FeedbackNotice } from "../ui/save-feedback";
import { useDemo } from "./use-demo";
import { useEvidencePackageReviewDraft } from "./EvidencePackageReviewDrafts";

type ReviewDecision = "relevant" | "requires_update" | "missing";

/** Read the immutable imported source separately from the clinician's current review. */
export function EvidencePackageHistory({ item, patientId }: { item: StoredEvidenceImport; patientId: string }) {
  if (item.patientId !== patientId) return null;
  return <PackageContent key={`${patientId}:${item.id ?? item.packageId}:${item.sourceVersion}`} item={item} patientId={patientId} />;
}

function PackageContent({ item, patientId }: { item: StoredEvidenceImport; patientId: string }) {
  const demo = useDemo();
  const { draft: { notes, pendingId, feedback }, update, begin } = useEvidencePackageReviewDraft(item, patientId, demo.user?.id, demo.user?.role);
  const items = demo.state.evidenceImportItems.filter((entry) => entry.patientId === patientId && entry.evidenceImportId === item.id);
  const source = record(item.originalPackage);
  const authorisation = record(source.sharingAuthorisation);
  const seal = record(source.seal);
  const clinician = demo.user?.role === "clinician";

  async function review(entry: EvidenceImportItem, decision: ReviewDecision) {
    if (!clinician || entry.patientId !== patientId || entry.evidenceImportId !== item.id) return;
    const entryKey = reviewItemKey(entry);
    const note = notes[entryKey] ?? entry.relevanceNote ?? "";
    if (decision !== "relevant" && !note.trim()) return;
    if (!begin(entryKey)) return;
    update((current) => ({ ...current, feedback: { ...current.feedback, [entryKey]: { text: "Recording source review...", failed: false } } }));
    try {
      if (decision === "relevant") await demo.reviewEvidenceImportItem(entry.id, decision);
      else await demo.reviewEvidenceImportItem(entry.id, decision, note);
      update((current) => ({ ...current, feedback: { ...current.feedback, [entryKey]: { text: "Source review recorded. The original imported evidence is unchanged.", failed: false } } }));
    } catch (error) {
      const detail = error instanceof Error ? error.message : "The request could not be completed.";
      update((current) => ({ ...current, feedback: { ...current.feedback, [entryKey]: { text: `We could not confirm that this source review was saved. Your reason is still here. Refresh the record before trying again. ${detail}`, failed: true } } }));
    } finally {
      update((current) => ({ ...current, pendingId: null }));
    }
  }

  return <Disclosure className="mt-4 py-4">
    <summary>{item.sourceSystem} · version {item.sourceVersion}</summary>
    <RecordMetadata className="mt-3"><span>Imported</span><time dateTime={item.importedAt}>{dateLabel(item.importedAt)}</time><span aria-hidden="true">·</span><span className="break-all">Source record: {item.sourceRecordId}</span></RecordMetadata>
    <p className="mt-2 text-xs leading-6 text-text-secondary">The sealed source snapshot, original dates and informants are retained unchanged.</p>
    {typeof authorisation.reference === "string" ? <p className="mt-2 break-words text-xs text-text-secondary">Sharing reference: {authorisation.reference}{typeof seal.version === "number" || typeof seal.version === "string" ? ` · package seal v${seal.version}` : ""}</p> : null}
    {items.length ? <div className="mt-4 divide-y divide-divider border-y border-divider">{items.map((entry) => {
      const entryKey = reviewItemKey(entry);
      const note = notes[entryKey] ?? entry.relevanceNote ?? "";
      const reasonId = `evidence-review-reason-${entry.id}`;
      const status = feedback[entryKey];
      return <article key={entry.id} aria-label={`Imported source item ${entry.sourceItemId}`} aria-busy={pendingId === entryKey} className="min-w-0 py-5">
        <header className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><RecordHeading level={5}>{entry.category.replaceAll("_", " ")}</RecordHeading><RecordMetadata className="mt-2"><span>{String(entry.informant.displayLabel ?? entry.informant.role ?? "Source")}</span><span aria-hidden="true">·</span><span>{entry.provenance.replaceAll("_", " ")}</span></RecordMetadata></div><Badge tone={entry.relevanceStatus === "relevant" ? "success" : "warning"}>{entry.relevanceStatus.replaceAll("_", " ")}</Badge></header>
        <RecordMetadata className="mt-2">{entry.observedAt ? <><span>Observed</span><time dateTime={entry.observedAt}>{dateLabel(entry.observedAt)}</time><span aria-hidden="true">·</span></> : null}<span>Recorded</span><time dateTime={entry.recordedAt}>{dateLabel(entry.recordedAt)}</time></RecordMetadata>
        <RecordText className="mt-3 max-w-prose">{typeof entry.payload.summary === "string" ? entry.payload.summary : "Structured source item retained."}</RecordText>
        <InlineDisclosure label="Source" accessibleLabel={`Original source details for ${entry.sourceItemId}, version ${entry.sourceVersion}`} className="mt-3"><LabelValueList className="mt-3 text-text-secondary"><LabelValue label="Source item">{entry.sourceItemId} · version {entry.sourceVersion}</LabelValue><LabelValue label="Source status">{entry.sourceStatus.replaceAll("_", " ")}</LabelValue><LabelValue label="Recorded response state">{entry.collectedState.replaceAll("_", " ")}</LabelValue><LabelValue label="Verification at source">{entry.verification.replaceAll("_", " ")}</LabelValue></LabelValueList></InlineDisclosure>
        {entry.relevanceNote ? <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-text-secondary">Recorded review reason: {entry.relevanceNote}</p> : null}
        {entry.reviewedAt ? <RecordMetadata className="mt-2"><span>Reviewed</span><time dateTime={entry.reviewedAt}>{dateLabel(entry.reviewedAt)}</time></RecordMetadata> : null}
        {clinician ? <fieldset disabled={pendingId !== null} className="mt-4 min-w-0 space-y-3"><label htmlFor={reasonId} className="block text-sm font-semibold text-heading">Reason for update or gap</label><Textarea id={reasonId} value={note} onChange={(event) => update((current) => ({ ...current, notes: { ...current.notes, [entryKey]: event.target.value } }))} className="max-w-xl" placeholder="Required when evidence needs updating or is missing" /><div className="flex min-w-0 flex-wrap gap-2"><Button variant="secondary" onClick={() => void review(entry, "relevant")}>Still relevant</Button><Button variant="ghost" disabled={!note.trim()} onClick={() => void review(entry, "requires_update")}>Needs updating</Button><Button variant="ghost" disabled={!note.trim()} onClick={() => void review(entry, "missing")}>Missing</Button></div></fieldset> : null}
        {status ? <FeedbackNotice tone={status.failed ? "error" : pendingId === entryKey ? "info" : "success"}>{status.text}</FeedbackNotice> : null}
      </article>;
    })}</div> : <p className="mt-4 text-sm text-text-secondary">No structured source items are available for this package.</p>}
  </Disclosure>;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function dateLabel(value: string) {
  return Number.isNaN(Date.parse(value)) ? "Date unavailable" : new Date(value).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

function reviewItemKey(entry: EvidenceImportItem) {
  return JSON.stringify([entry.id, entry.sourceItemId, entry.sourceVersion]);
}
