import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Badge as MasterBadge } from "../ui/badge";
import { SaveFeedback as MasterSaveFeedback, FeedbackNotice as MasterFeedbackNotice, type SaveState } from "../ui/save-feedback";
import { ActionMenu as MasterActionMenu } from "../ui/action-menu";
import { EvidenceInfo as MasterEvidenceInfo } from "../ui/evidence-info";
import { Select } from "../ui/input";

const meta = { title: "Components/Feedback and actions", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Badge: Story = { render: () => <div className="flex flex-wrap gap-3"><MasterBadge>Neutral</MasterBadge><MasterBadge tone="success">Saved</MasterBadge><MasterBadge tone="warning">Review pending</MasterBadge><MasterBadge tone="info">Information</MasterBadge></div> };
function SaveExample() {
  const [state, setState] = useState<SaveState>("saved");
  return <div className="max-w-lg"><label className="text-sm font-semibold text-heading">Feedback state<Select className="mt-2" value={state} onChange={(event) => setState(event.target.value as SaveState)}>{["idle", "saving", "saved", "error", "pending", "unconfirmed"].map((value) => <option key={value}>{value}</option>)}</Select></label><MasterSaveFeedback state={state} savedWhere="the synthetic preview" error="The preview is offline" onRetry={() => setState("saving")} /></div>;
}
export const SaveFeedback: Story = { render: () => <SaveExample /> };
export const SaveError: Story = { render: () => <MasterSaveFeedback state="error" error="A connection could not be established" onRetry={() => undefined} /> };
function MenuExample() {
  const [selected, setSelected] = useState("No action selected");
  return <div className="min-h-72"><div className="flex justify-end"><MasterActionMenu label="Record actions" actions={[{ label: "View source", onSelect: () => setSelected("View source selected") }, { label: "Edit record", onSelect: () => setSelected("Edit record selected") }, { label: "Remove record", destructive: true, onSelect: () => setSelected("Remove record selected") }]} /></div><p role="status" className="mt-4 text-sm text-text-secondary">{selected}</p></div>;
}
export const ActionMenu: Story = { render: () => <MenuExample /> };
export const EvidenceInfo: Story = { render: () => <MasterEvidenceInfo explanationKey="storybook-layout" /> };
export const MissingEvidenceInfo: Story = { render: () => <><p className="text-sm text-text-secondary">With no explanation in the fixture, the component correctly renders nothing.</p><MasterEvidenceInfo explanationKey="unavailable-preview-explanation" /></> };

export const FeedbackNotice: Story = { render: () => <div className="max-w-lg"><MasterFeedbackNotice tone="success">Preferences saved.</MasterFeedbackNotice><MasterFeedbackNotice tone="info">Saving your changes...</MasterFeedbackNotice><MasterFeedbackNotice tone="warning">A response is still pending.</MasterFeedbackNotice><MasterFeedbackNotice tone="error">The save could not be confirmed. Your input is still here.</MasterFeedbackNotice></div> };
