import { useState } from "react";
import "../../family-communication.css";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUpRight, BookOpen, ClipboardList, Pause, Plus } from "lucide-react";
import { RecordRow } from "../../ui/record-row";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { LabelValue, LabelValueList } from "../../ui/label-value";
import { FamilySectionLabel, FamilySurface } from "../../ui/family/surface";
import { Disclosure } from "../../ui/disclosure";

const meta = { title: "Components/Record rows", component: RecordRow, args: { title: "Record title" }, tags: ["autodocs"], parameters: { docs: { description: { component: "One record hierarchy for goals, tasks, requests, summaries and timelines. These examples use synthetic data. Title, metadata, supporting content and responsive actions come from the same master." } } } } satisfies Meta<typeof RecordRow>;
export default meta;
type Story = StoryObj<typeof meta>;

function GoalExample() {
  return <RecordRow title="Morning routine" leading={<><ClipboardList aria-hidden="true" /><span className="sr-only">In progress</span></>} leadingKind="icon" metadata="Family defined · A current goal for your family"
    actions={<Button variant="secondary">Update goal</Button>}
    details={<LabelValueList><LabelValue label="How we keep track">A number (mornings)</LabelValue><LabelValue label="Target date">No date set</LabelValue></LabelValueList>}>
    <LabelValueList><LabelValue label="Why this matters to your family">A synthetic family goal for a reusable component example.</LabelValue><LabelValue label="Latest update" detail={<time dateTime="2026-12-01">1 Dec 2026</time>}>3 mornings</LabelValue></LabelValueList>
  </RecordRow>;
}
export const Goal: Story = { render: () => <GoalExample /> };
export const Task: Story = { render: () => <RecordRow title="Family questionnaire" leading={<ClipboardList aria-hidden="true" />} leadingKind="icon" metadata={<>Questionnaire · <time dateTime="2026-12-06">Due 6 Dec 2026</time></>} description="Complete the questionnaire assigned to your family." actions={<Button>Open questionnaire</Button>} /> };
export const Compact: Story = { render: () => <RecordRow title="Family questionnaire" density="compact" metadata="Questionnaire · No due date recorded" actions={<Button>Open questionnaire</Button>} /> };
export const DisclosureHeader: Story = { render: () => <Disclosure><summary><RecordRow as="div" density="flush" title="Family questionnaire" leading={<ClipboardList aria-hidden="true" />} leadingKind="icon" badge={<Badge>Not started</Badge>} metadata="One-off request · No answers saved" /></summary><p className="mt-4">Details and native expand/collapse remain owned by Disclosure.</p></Disclosure> };
export const Narrative: Story = { render: () => <RecordRow title="Everyday observation" headingVariant="domain" eyebrow={<FamilySectionLabel><time dateTime="2026-12-02">2 Dec 2026</time></FamilySectionLabel>} description="An original family observation, retained with its date and source." metadata="Parent report" /> };
export const LongContent: Story = { render: () => <div className="max-w-sm"><RecordRow title="A longer record title that needs to wrap naturally on a narrow screen" leading={<ClipboardList aria-hidden="true" />} leadingKind="icon" metadata="Recorded by the family · Original source retained" description="Supporting text can contain several sentences. The action wraps below the content without squeezing the title or changing the reading order." actions={<><Button>Continue questionnaire</Button><Button variant="ghost"><Plus aria-hidden="true" />Add a note</Button></>} /></div> };

export const Paused: Story = { render: () => <RecordRow title="A paused family goal" leading={<><Pause aria-hidden="true" /><span className="sr-only">Paused</span></>} leadingKind="icon" metadata="Family defined · Paused for now, with updates kept" actions={<Button variant="secondary">Update goal</Button>} /> };

export const SharedSummaryHeader: Story = { render: () => <FamilySurface as="article"><Disclosure><summary><RecordRow as="div" density="flush" title="Family review summary" leading={<BookOpen aria-hidden="true" />} leadingKind="icon" eyebrow={<FamilySectionLabel>Shared <time dateTime="2026-11-28">28 Nov 2026</time></FamilySectionLabel>} metadata={<><Badge tone="success">Approved</Badge><span>Version 1</span></>} /></summary><p className="mt-4">The date, title and approval metadata use the record-row master's spacing.</p></Disclosure></FamilySurface> };

function MessageClickAreaExample() {
  const [opened, setOpened] = useState(false);
  return <><RecordRow className="family-message-thread" density="compact" title="A synthetic message for your family" metadata={<><Badge tone="info">Care Coordination</Badge><span>1 entry · 2 Dec 2026</span></>} badge={<Badge tone="warning">Unread</Badge>} actionsPlacement="inline" actions={<Button variant="ghost" className="family-message-thread-open" aria-label="Open conversation: A synthetic message for your family" onClick={() => setOpened(true)}><ArrowUpRight className="size-4" aria-hidden="true" /></Button>} /><p role="status">{opened ? "Conversation opened" : "Click anywhere in the message row"}</p></>;
}
export const MessageFullRowClick: Story = { render: () => <MessageClickAreaExample /> };
