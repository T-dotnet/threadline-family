import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { FamilyNotePrompt } from "../../app/FamilyNotePrompt";

const meta = { title: "Patterns/Family note prompt", tags: ["autodocs"], component: FamilyNotePrompt } satisfies Meta<typeof FamilyNotePrompt>;
export default meta;
type Story = StoryObj<typeof meta>;

function SavedPrompt() {
  const [notice, setNotice] = useState("");
  return <div className="family-workspace" style={{ display: "block", minHeight: 0 }}><div className="family-understanding"><FamilyNotePrompt childName="Priya" onAddNote={() => setNotice("Add a note selected.")} />{notice ? <p role="status" className="mt-4 text-sm text-text-secondary">{notice}</p> : null}</div></div>;
}

export const SavedForReuse: Story = { args: { childName: "Priya", onAddNote: () => undefined }, render: () => <SavedPrompt /> };
