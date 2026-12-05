import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button } from "../../ui/button";
import { Disclosure } from "../../ui/disclosure";
import { Modal, ModalActions } from "../../ui/modal";
import { Input } from "../../ui/input";
import { EmptyState, PageHeader } from "../../ui/section";
import { SectionNavigation } from "../../ui/section-navigation";
import { FormField } from "../../ui/form";
import { FamilyPicture } from "../../app/FamilyUnderstandingView";
import { FamilyReviewSummaries } from "../../app/FamilyReviewSummaries";

const meta = { title: "Patterns/Family presentation", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
function PictureExample({ action = "summary" }: { action?: "summary" | "add-note" }) { const [notice, setNotice] = useState(""); return <div className="family-workspace" style={{ display: "block", minHeight: 0 }}><FamilyPicture action={action} patientId="patient-priya" onOpenSummary={() => setNotice("The approved shared summary action was chosen.")} onAddNote={() => setNotice("The add-note action was chosen.")} />{notice ? <p role="status" className="mt-4 text-sm text-text-secondary">{notice}</p> : null}</div>; }
export const ThePictureSoFar: Story = { render: () => <PictureExample /> };
export const PictureAddContribution: Story = { render: () => <PictureExample action="add-note" /> };
export const PictureWithoutSummary: Story = { parameters: { familySummary: false }, render: () => <PictureExample /> };
export const SharedReviewExpanded: Story = { render: () => <div className="family-workspace" style={{ display: "block", minHeight: 0 }}><FamilyReviewSummaries patientId="patient-priya" openId="storybook-shared-family-summary" /></div> };
export const SharedReviewsCollapsed: Story = { render: () => <div className="family-workspace" style={{ display: "block", minHeight: 0 }}><FamilyReviewSummaries patientId="patient-priya" openId={null} /></div> };
export const PageHeading: Story = { render: () => <div className="family-workspace" style={{ display: "block", minHeight: 0 }}><PageHeader title="A clear picture of how Priya is doing." context="Your story · What's happening" description="Family notes and shared summaries" actions={<Button>Add a note</Button>} /></div> };
export const SourceDisclosure: Story = { render: () => <div className="max-w-2xl"><Disclosure><summary>Original date and source</summary><dl className="mt-5 grid grid-cols-2 gap-4 text-sm"><dt className="text-text-secondary">Recorded</dt><dd>4 Dec 2026</dd><dt className="text-text-secondary">Source</dt><dd>Family observation</dd></dl></Disclosure></div> };
export const Empty: Story = { render: () => <EmptyState title="Your updates will appear here" description="Keep an everyday observation or something going well in your family's own words." action={<Button>Add a note</Button>} /> };
function TabsExample() { const [view, setView] = useState("current"); return <div className="max-w-2xl"><SectionNavigation id="family-example" label="Example views" mode="tabs" items={[{ value: "current", label: "Current updates" }, { value: "earlier", label: "Earlier updates" }]} value={view} onChange={setView} panelId="family-example-panel" /><div id="family-example-panel" role="tabpanel" aria-labelledby={"family-example-" + view} className="py-6 text-sm text-text-secondary">{view === "current" ? "Your current updates." : "Your earlier updates remain available."}</div></div>; }
export const NavigationTabs: Story = { render: () => <TabsExample /> };
function DialogExample() { const [open, setOpen] = useState(false); return <><Button onClick={() => setOpen(true)}>Open a protected form</Button>{open ? <Modal title="Keep a family note" description="An isolated example of the shared protected dialog." onClose={() => setOpen(false)}><FormField label="Your note"><Input placeholder="Type to exercise the discard protection" /></FormField><ModalActions /></Modal> : null}</>; }
export const ProtectedDialog: Story = { render: () => <DialogExample /> };
