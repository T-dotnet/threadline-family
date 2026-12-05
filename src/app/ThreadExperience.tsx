import { Check, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import type { DemoState, ReceivedThreadItem } from "../domain/model";
import { productDisplayName, receivedItemDate, receivedItemLabel, receivedItemProvider, receivedItemRole, threadContributions, threadSummary, type ThreadContribution } from "../domain/thread-experience";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Section, SectionContent } from "../ui/section";
import { RecordTimeline, RecordTimelineEntry } from "../ui/record-timeline";
import { ThreadLine, ThreadMark } from "../ui/thread-line";

export function ThreadHomeStrip({ state, patientId, childName, audience, onOpen }: { state: DemoState; patientId: string; childName: string; audience: "family" | "clinician"; onOpen(): void }) {
  const contributions = useMemo(() => threadContributions(state, patientId), [state, patientId]);
  const title = audience === "family" ? `${childName}'s Thread` : `${childName}'s shared history`;
  return <button type="button" onClick={onOpen} className="divider-row mt-6 block w-full py-5 text-left transition" aria-label={`Open ${title}`}>
    <span className="flex items-start justify-between gap-4">
      <span>
        <span className="block text-xs font-semibold uppercase tracking-label text-primary">{title}</span>
        <span className="mt-1 block text-sm text-text-secondary">{audience === "family" ? "Continue the Thread, at your own pace." : "Source-attributed information shared with Threadline."}</span>
      </span>
      <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
    </span>
    <ThreadLine contributions={contributions} size="strip" className="mt-2" />
    <span className="block text-sm font-semibold text-heading">{threadSummary(contributions)}</span>
    <span className="mt-1 block text-xs text-text-secondary">Each product shows only what has been shared with it.</span>
  </button>;
}

export function NewThreadItemCard({ state, patientId, childName, audience }: { state: DemoState; patientId: string; childName: string; audience: "family" | "clinician" }) {
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const contribution = useMemo(() => threadContributions(state, patientId).filter((item) => item.receivedItem?.currentStatus === "current").at(-1), [state, patientId]);
  if (!contribution?.receivedItem || contribution.id === dismissedId) return null;
  const item = contribution.receivedItem;
  return <Section className="mt-5">
    <SectionContent className="">
      <div className="flex items-start gap-3">
        <ThreadMark contribution={contribution} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-label text-primary">{audience === "family" ? "New in your Thread" : `New in ${childName}'s shared history`}</p>
          <h2 className="mt-2 font-serif text-2xl text-heading">{receivedItemLabel(item)}</h2>
          <ThreadAttribution item={item} audience={audience} compact />
          {item.originSystem === "snap5" ? <p className="mt-3 text-xs text-text-secondary">A screening result is not a diagnosis. Threadline shows the information as SNAP-5 reported it and does not interpret it.</p> : null}
          <Button className="mt-4" variant="secondary" onClick={() => setDismissedId(contribution.id)}><Check className="h-4 w-4" />Got it</Button>
        </div>
      </div>
    </SectionContent>
  </Section>;
}

export function ThreadAttribution({ item, audience, compact = false }: { item: ReceivedThreadItem; audience: "family" | "clinician"; compact?: boolean }) {
  const contribution: ThreadContribution = { id: item.id, patientId: item.patientId, role: receivedItemRole(item), label: receivedItemLabel(item), date: receivedItemDate(item), originSystem: item.originSystem, receivedItem: item };
  const status = item.clinicalStatus === "clinician_confirmed" ? "Clinician confirmed" : item.clinicalStatus === "awaiting_clinician_review" ? "Awaiting clinician review" : "Family-provided history";
  return <div className={compact ? "mt-2" : "mt-3 rounded-xl bg-workspace-bg p-3"}>
    <div className="flex items-start gap-2">
      {compact ? null : <ThreadMark contribution={contribution} />}
      <div className="min-w-0 flex-1">
        <p className="text-sm text-text-secondary">Added {audience === "family" ? "to your Thread" : "to shared history"} from <strong className="font-semibold text-heading">{productDisplayName(item.originSystem)}</strong>.</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary"><span>{receivedItemProvider(item)}</span><span>·</span><Badge tone="info">{roleLabel(receivedItemRole(item))}</Badge><span>· {formatDate(receivedItemDate(item))}</span></div>
        <div className="mt-2 flex flex-wrap"><Badge tone={item.clinicalStatus === "clinician_confirmed" ? "success" : item.clinicalStatus === "awaiting_clinician_review" ? "warning" : "info"}>{status}</Badge></div>
      </div>
    </div>
  </div>;
}

export function ReceivedThreadHistory({ state, patientId, audience }: { state: DemoState; patientId: string; audience: "family" | "clinician" }) {
  const items = state.receivedThreadItems.filter((item) => item.patientId === patientId).sort((left, right) => right.receivedAt.localeCompare(left.receivedAt));
  if (!items.length) return null;
  return <section aria-label="Shared history" className="min-w-0">
      <h2 className="font-serif text-2xl text-heading">{audience === "family" ? "Information shared with Threadline" : "Shared history"}</h2>
      <p className="mt-1 text-sm text-text-secondary">Original sources, informants and dates remain distinct. Receiving information does not confirm it clinically.</p>
      <RecordTimeline label="Shared records">
        {items.map((item) => <RecordTimelineEntry key={item.id} title={receivedItemLabel(item)} date={receivedItemDate(item)} kind={productDisplayName(item.originSystem)} source={receivedItemProvider(item)} sourceRecordKey={item.id}
          badge={<Badge tone={item.currentStatus === "current" ? "success" : item.currentStatus === "quarantined" ? "warning" : "neutral"}>{item.currentStatus.replaceAll("_", " ")}</Badge>}>
          <ThreadAttribution item={item} audience={audience} compact />
          {item.currentStatus === "withdrawn" ? <p className="mt-3 text-sm text-warning">The source withdrew this item. It remains visible as an auditable historical record and is not current information.</p> : null}
          {item.derivativeReviewRequired ? <p className="mt-3 text-sm font-semibold text-warning">A source correction requires clinician review.</p> : null}
          {item.originSystem === "snap5" ? <p className="mt-3 text-xs text-text-secondary">A screening result is not a diagnosis. Threadline shows it as SNAP-5 reported it and does not interpret it.</p> : null}
        </RecordTimelineEntry>)}
      </RecordTimeline>
  </section>;
}

function roleLabel(role: ReturnType<typeof receivedItemRole>): string {
  return role === "school" ? "school" : role;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}
