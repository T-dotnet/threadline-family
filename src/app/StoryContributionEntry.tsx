import type { StoryDevelopment } from "../domain/story";
import { displayDate } from "../domain/longitudinal";
import { sentenceLabel } from "../domain/story";
import { storyContributionDetails } from "../domain/story-contribution-details";
import { Badge } from "../ui/badge";
import { LabelValue, LabelValueList } from "../ui/label-value";
import { RecordNarrative, RecordTimelineEntry } from "../ui/record-timeline";
import { RecordRow } from "../ui/record-row";
import { InlineDisclosure } from "../ui/inline-disclosure";
import { useDemo } from "./use-demo";

const kinds: Record<StoryDevelopment["kind"], string> = {
  care: "Care event", measurement: "Measurement", observation: "Observation", strength: "Strength",
  goal: "Goal update", life: "Service or support activity", shared: "Shared information", review: "Clinical review",
};

export function StoryContributionEntry({ item, headingLevel = 3, appearance = "timeline", showDetails = true }: { item: StoryDevelopment; headingLevel?: 3 | 4 | 5; appearance?: "timeline" | "area"; showDetails?: boolean }) {
  const { state } = useDemo();
  const details = storyContributionDetails(state, item);
  const sourceDetails = showDetails && details.fields.length ? <LabelValueList>{details.fields.map((field) => <LabelValue key={field.label} label={field.label}><span className="[overflow-wrap:anywhere]">{field.value}</span></LabelValue>)}</LabelValueList> : undefined;
  if (appearance === "area") {
    const labels = [...new Set([kinds[item.kind], sentenceLabel(item.source), details.status].filter(Boolean))];
    return <li><RecordRow className="family-understanding-area" title={item.title} headingLevel={headingLevel} headingVariant="domain"
      eyebrow={<time className="family-section-label family-understanding-record-date" dateTime={item.date}>{displayDate(item.date)}</time>}>
      {item.detail ? <RecordNarrative text={item.detail} label={`${item.title}, ${displayDate(item.date)}`} /> : null}
      <div className="family-understanding-area-sources">{labels.map((label) => <span key={label}>{label}</span>)}{item.clinicianOnly ? <Badge tone="warning">Clinician only</Badge> : null}</div>
      {sourceDetails ? <InlineDisclosure className="family-understanding-care-details" label="Record details" accessibleLabel={`Record details for ${item.title}, ${displayDate(item.date)}`}>{sourceDetails}</InlineDisclosure> : null}
    </RecordRow></li>;
  }
  return <RecordTimelineEntry title={item.title} date={item.date} headingLevel={headingLevel} kind={item.title.trim().toLocaleLowerCase("en-AU") === kinds[item.kind].toLocaleLowerCase("en-AU") ? undefined : kinds[item.kind]} source={item.source} showSource={false} metadata={details.status}
    badge={item.clinicianOnly ? <Badge tone="warning">Clinician only</Badge> : undefined}
    sourceLabel="Record details" sourceDetails={sourceDetails}>
    {item.detail ? <RecordNarrative text={item.detail} label={`${item.title}, ${displayDate(item.date)}`} /> : null}
  </RecordTimelineEntry>;
}
