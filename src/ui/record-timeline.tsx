import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import { displayDate } from "../domain/longitudinal";
import { sentenceLabel } from "../domain/story";
import { Badge, type BadgeTone } from "./badge";
import { InlineDisclosure } from "./inline-disclosure";
import { cn } from "./utils";
import { RecordMetadata, RecordText } from "./record-content";
import { RecordRow } from "./record-row";
export { RecordHeading, RecordMetadata, RecordText } from "./record-content";

export function RecordTimeline({ label, children, hidden = false, variant = "timeline", className }: { label: string; children: ReactNode; hidden?: boolean; variant?: "timeline" | "request"; className?: string }) {
  return <ol data-ui="record-timeline" data-variant={variant} aria-label={label} hidden={hidden} className={hidden ? "hidden" : cn("mt-3 divide-y divide-divider", className)}>{children}</ol>;
}

export function RecordTimelineEntry({ title, date, dateLabel, dateFallback = "No date recorded", kind, kindTone = "info", metadata, source, showSource = true, sourceRecordKey, sourceLabel = "Source", sourceDetails, sourceDisclosure, informant, badge, badgePlacement = "heading", headingLevel = 3, hidden = false, variant = "timeline", actions, children }: {
  title: string;
  hidden?: boolean;
  date: string | null;
  dateLabel?: string;
  dateFallback?: string;
  kind?: string;
  kindTone?: BadgeTone;
  metadata?: ReactNode;
  source: string;
  showSource?: boolean;
  sourceRecordKey?: string;
  sourceLabel?: string;
  sourceDetails?: ReactNode;
  sourceDisclosure?: ReactNode;
  informant?: string;
  badge?: ReactNode;
  badgePlacement?: "heading" | "metadata";
  headingLevel?: 3 | 4 | 5;
  variant?: "timeline" | "request";
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const request = variant === "request";
  const metadataBadge = badgePlacement === "metadata" ? badge : null;
  const recordedDate = date ? <time dateTime={date}>{dateLabel ? `${dateLabel} ` : ""}{displayDate(date)}</time> : <span>{dateFallback}</span>;
  const attribution = sourceDisclosure ?? <div data-ui="record-source" className="mt-4 min-w-0 space-y-1 text-xs font-normal leading-[1.5] text-text-secondary">
    {showSource ? <p>Source: {sentenceLabel(source || "Recorded in Threadline")}</p> : null}
    {sourceRecordKey ? <p className="[overflow-wrap:anywhere]">Record reference: {sourceRecordKey}</p> : null}
    {sourceDetails ? <InlineDisclosure label={sourceLabel} accessibleLabel={`${sourceLabel} for ${title}${informant ? `, ${informant}` : ""}${date ? `, ${displayDate(date)}` : ""}`}>{sourceDetails}</InlineDisclosure> : null}
  </div>;
  return <li data-ui="record-timeline-entry" hidden={hidden} className={hidden ? "hidden" : undefined}>
    <RecordRow title={title} headingLevel={headingLevel} leading={!request ? <RecordMetadata>{recordedDate}</RecordMetadata> : undefined} leadingKind="date" actions={actions} badge={badgePlacement === "heading" ? badge : undefined}
      metadata={kind || informant || metadata || request || metadataBadge ? <>
              {kind ? <Badge tone={kindTone}>{kind}</Badge> : null}
              {metadataBadge}
              {informant ? <>{kind || metadataBadge ? <span aria-hidden="true">·</span> : null}<span className="first-letter:uppercase">{informant}</span></> : null}
              {metadata ? <>{kind || metadataBadge || informant ? <span aria-hidden="true">·</span> : null}<span>{metadata}</span></> : null}
              {request ? <>{kind || metadataBadge || informant || metadata ? <span aria-hidden="true">·</span> : null}{recordedDate}</> : null}
            </> : undefined}>
      {children ? <div data-ui="record-content" className="mt-3 min-w-0 max-w-prose space-y-2 text-sm leading-[1.7] text-text-primary">{children}</div> : null}
      {attribution}
    </RecordRow>
  </li>;
}

/** Collapse only text that actually exceeds the preview at the current width. */
export function RecordNarrative({ text, label }: { text: string; label: string }) {
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const content = container.current?.querySelector<HTMLElement>('[data-ui="record-text"]');
    if (!content) return;
    let active = true;
    const measure = () => {
      if (active) setOverflows(content.scrollHeight > (Number.parseFloat(getComputedStyle(content).lineHeight) || 24) * 3 + 1);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(content);
    void document.fonts?.ready.then(measure);
    return () => { active = false; observer?.disconnect(); };
  }, [text]);
  return <div ref={container} data-ui="record-narrative" className="min-w-0">
    <RecordText id={id} className={cn("[overflow-wrap:anywhere]", !expanded && "line-clamp-3")}>{text}</RecordText>
    {overflows || expanded ? <Button variant="link" className="min-h-11" aria-expanded={expanded} aria-controls={id} aria-label={`${expanded ? "Show less" : "Read more"} of ${label}`} onClick={() => setExpanded((current) => !current)}>{expanded ? "Show less" : "Read more"}</Button> : null}
  </div>;
}
