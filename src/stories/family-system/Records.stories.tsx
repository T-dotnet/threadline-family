import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import { Disclosure } from "../../ui/disclosure";
import { DisclosureRow } from "../../ui/disclosure-row";
import { InlineDisclosure } from "../../ui/inline-disclosure";
import { RecordTimeline, RecordTimelineEntry, RecordText } from "../../ui/record-timeline";
import { RecordFilterField, RecordListControls, RecordSearchField } from "../../ui/record-list-controls";
import { FeedbackNotice, SaveFeedback, type SaveState } from "../../ui/save-feedback";

const meta = { title: "Components/Records and feedback", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const NativeDisclosure: Story = { render: () => <Disclosure><summary>Original date and source</summary><RecordText className="mt-4">Recorded on 4 Dec 2026 by a family member. This is a synthetic example.</RecordText></Disclosure> };
export const DisclosureExpanded: Story = { render: () => <Disclosure open><summary>Original date and source</summary><RecordText className="mt-4">Original source details stay available below the summary.</RecordText></Disclosure> };
export const DisclosureRowMaster: Story = { render: () => <DisclosureRow label="Source details" summary="Family observation · 4 Dec 2026"><RecordText>The family's original wording is retained here.</RecordText></DisclosureRow> };
export const DisclosureRowExpanded: Story = { render: () => <DisclosureRow defaultOpen label="Source details" summary="Family observation · 4 Dec 2026"><RecordText>The family's original wording is retained here.</RecordText></DisclosureRow> };
export const InlineDetails: Story = { render: () => <InlineDisclosure label="View source" accessibleLabel="View source of this family observation"><RecordText>Original date: 4 Dec 2026. Reporter: family member.</RecordText></InlineDisclosure> };
export const Timeline: Story = { render: () => <RecordTimeline label="Example family updates"><RecordTimelineEntry title="An everyday observation" date="2026-12-04" source="Family observation" kind="Story" badge={<Badge tone="info">Family</Badge>}><RecordText>A short example in the family's own words.</RecordText></RecordTimelineEntry><RecordTimelineEntry title="An earlier update" date="2026-12-01" source="Family observation" sourceDetails="This entry retains its original reporter and date."><RecordText>Earlier information remains available in the same list.</RecordText></RecordTimelineEntry></RecordTimeline> };
function Filters() {
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("all");
  return <><RecordListControls><RecordSearchField label="Search updates" placeholder="Search the example list" value={search} onChange={setSearch} /><RecordFilterField label="Source" value={source} onChange={setSource} options={[{ value: "all", label: "All sources" }, { value: "family", label: "Family observations" }]} /></RecordListControls><p role="status" className="mt-4 text-sm text-text-secondary">{search ? `Searching for “${search}”` : "Showing all updates"} · {source === "all" ? "All sources" : "Family observations"}</p></>;
}
export const ListControls: Story = { render: () => <Filters /> };
export const NoticeTones: Story = { render: () => <div className="max-w-2xl">{(["success", "info", "warning", "error"] as const).map(tone => <FeedbackNotice key={tone} tone={tone}>{tone === "success" ? "Your change was saved." : tone === "info" ? "Your original record stays available." : tone === "warning" ? "Keep your own copy of this document." : "Your change could not be saved."}</FeedbackNotice>)}</div> };
export const SaveStates: Story = { render: () => <div className="max-w-2xl">{(["saving", "saved", "pending", "unconfirmed", "error"] as SaveState[]).map(state => <SaveFeedback key={state} state={state} savedWhere="your record" error="Try again when ready" />)}</div> };
function RetryExample() { const [saved, setSaved] = useState(false); return <><SaveFeedback state={saved ? "saved" : "error"} error="The example save did not finish" onRetry={() => setSaved(true)} />{saved ? <Button className="mt-4" variant="ghost" onClick={() => setSaved(false)}>Reset example</Button> : null}</>; }
export const RetryFeedback: Story = { render: () => <RetryExample /> };
