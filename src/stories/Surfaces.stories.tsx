import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ClipboardList, Search } from "lucide-react";
import { Section as MasterSection, SectionHeader as MasterHeader, SectionContent as MasterContent, DividerList as MasterList, Divider as MasterDivider, PageHeader as MasterPageHeader, PageContainer as MasterPageContainer, SectionHeading as MasterSectionHeading, EmptyState as MasterEmptyState } from "../ui/section";
import { Card, CardHeader, CardContent } from "../ui/card";
import { Disclosure as MasterDisclosure } from "../ui/disclosure";
import { DisclosureRow as MasterDisclosureRow } from "../ui/disclosure-row";
import { InlineDisclosure as MasterInlineDisclosure, DisclosureTrigger as MasterTrigger } from "../ui/inline-disclosure";
import { Button } from "../ui/button";

const meta = { title: "Components/Divider surfaces", tags: ["autodocs"], decorators: [(Story) => <div className="mx-auto max-w-3xl"><Story /></div>] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
function SectionExample() {
  return <MasterSection><MasterHeader heading="Care records" description="One section boundary, shared spacing, no enclosing box." /><MasterContent><MasterList>{["Family observation", "Care team update", "Review preparation"].map((title) => <div key={title} className="flex flex-wrap items-center justify-between gap-3 py-5"><p className="font-semibold text-heading">{title}</p><Button variant="ghost">View record</Button></div>)}</MasterList></MasterContent></MasterSection>;
}
export const Section: Story = { render: () => <SectionExample /> };
export const SectionHeader: Story = { render: () => <MasterSection><MasterHeader heading="Section heading" description="Shared serif heading and vertical rhythm." /></MasterSection> };
export const SectionHeaderWithAction: Story = { render: () => <MasterSection><MasterHeader heading="Messages" description="Shared title, description and action placement." actions={<Button>New message</Button>} /></MasterSection> };
export const SectionContent: Story = { render: () => <MasterSection><MasterHeader heading="Content" /><MasterContent><p className="text-sm leading-6 text-text-secondary">Content sits on the workspace surface and wraps naturally on smaller screens.</p></MasterContent></MasterSection> };
export const DividerList: Story = { render: () => <MasterList>{["First record", "Second record", "Third record"].map((text) => <p key={text} className="py-5">{text}</p>)}</MasterList> };
export const Divider: Story = { render: () => <div className="space-y-6"><p>First section</p><MasterDivider /><p>Next section</p></div> };
export const PageHeader: Story = { render: () => <MasterPageHeader title="Clients" description="Shared title, description and action placement." actions={<Button>Add client</Button>} /> };
export const Disclosure: Story = { render: () => <MasterDisclosure><summary>Source details</summary><p className="mt-4 text-sm text-text-secondary">Synthetic layout example. The original source stays available on request.</p></MasterDisclosure> };
export const DisclosureRow: Story = { render: () => <MasterDisclosureRow label="Earlier records" summary="Expand to view the dated entries."><p className="text-sm">Synthetic entry shown after expansion.</p></MasterDisclosureRow> };
export const InlineDisclosure: Story = { render: () => <MasterInlineDisclosure label="Source"><p>Recorded in the synthetic component preview.</p></MasterInlineDisclosure> };
function ControlledTrigger() {
  const [open, setOpen] = useState(false);
  return <><MasterTrigger label="Details" expanded={open} panelId="controlled-details" onToggle={() => setOpen((value) => !value)} />{open ? <div id="controlled-details" className="mt-4 border-t border-divider pt-4">Controlled disclosure content.</div> : null}</>;
}
export const DisclosureTrigger: Story = { render: () => <ControlledTrigger /> };
export const LegacyCardAliases: Story = { render: () => <Card><CardHeader heading="Compatibility aliases" /><CardContent>Card, CardHeader and CardContent use exactly the same master sections. Application pages import Section directly.</CardContent></Card> };

export const PageContainer: Story = { render: () => <MasterPageContainer><MasterPageHeader title="Worklist" description="Shared page width and responsive gutters." /><MasterSectionHeading>Current work</MasterSectionHeading></MasterPageContainer> };
export const SectionHeading: Story = { render: () => <div className="space-y-4"><MasterSectionHeading>Section title</MasterSectionHeading><MasterSectionHeading level={3}>Subsection title</MasterSectionHeading></div> };
export const EmptyState: Story = { render: () => <MasterEmptyState icon={ClipboardList} title="No care events recorded yet" description="Start with an observation, a care event or something that matters to this child. Each record keeps its date and source." action={<Button>Add first care record</Button>} /> };
export const EmptySearch: Story = { render: () => <MasterEmptyState icon={Search} title="No matching records" description="Try another search or clear the filters." action={<Button variant="secondary">Clear search</Button>} /> };
export const EmptyReadOnly: Story = { render: () => <MasterEmptyState compact icon={ClipboardList} title="No previous reviews yet" description="Completed reviews and their reports will appear here with their dates and sources." /> };

export const SectionDensities: Story = { render: () => <div className="space-y-6">{(["section", "embedded", "divided", "compact"] as const).map((variant) => <MasterSection key={variant}><MasterHeader heading={`${variant} section`} description="Shared density variant." variant={variant} /><MasterContent variant={variant === "section" ? "section" : variant === "divided" ? "divided" : "embedded"}>The master owns this spacing.</MasterContent></MasterSection>)}</div> };
