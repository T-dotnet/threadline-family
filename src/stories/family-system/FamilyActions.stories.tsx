import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { BookOpen, ChevronLeft, Upload } from "lucide-react";
import { FamilyChoiceButton, FamilyDropzone, FamilyNavigationButton, FamilyPictureAction } from "../../ui/family";
import { FileInput } from "../../ui/input";
import { FeedbackNotice } from "../../ui/save-feedback";

const meta = { title: "Components/Family actions", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
function PictureActionExample() { const [chosen, setChosen] = useState(false); return <><FamilyPictureAction icon={BookOpen} label="View your story" description="Your family's original words" showArrow onClick={() => setChosen(true)} />{chosen ? <FeedbackNotice>The story action was chosen.</FeedbackNotice> : null}</>; }
export const PictureAction: Story = { render: () => <PictureActionExample /> };
export const DisabledPictureAction: Story = { render: () => <FamilyPictureAction disabled icon={BookOpen} label="View your story" description="Action unavailable" /> };
function ChoiceExample() { const [selected, setSelected] = useState("story"); return <div className="family-priority-connection-list">{[["story", "Your story"], ["assessment", "Assessment"], ["reviews", "Shared reviews"]].map(([value, label]) => <FamilyChoiceButton key={value} selected={selected === value} onClick={() => setSelected(value)}>{label}</FamilyChoiceButton>)}</div>; }
export const ConnectionChoices: Story = { render: () => <ChoiceExample /> };
export const ProfileChoice: Story = { render: () => <FamilyChoiceButton variant="profile" selected><span className="family-profile-avatar" aria-hidden="true">P</span><span>Priya's workspace</span></FamilyChoiceButton> };
function UploadExample() {
  const input = useRef<HTMLInputElement>(null);
  const [filename, setFilename] = useState("");
  return <div className="family-doclocker max-w-xl"><FileInput ref={input} aria-label="Choose an example document" accept=".txt,.pdf" onChange={event => setFilename(event.target.files?.[0]?.name ?? "")} /><FamilyDropzone onClick={() => input.current?.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); setFilename(event.dataTransfer.files[0]?.name ?? ""); }}><Upload aria-hidden="true" /><span>Choose a file or drop it here</span><small>Example only. The file is not stored.</small></FamilyDropzone>{filename ? <FeedbackNotice>Selected {filename}. This example does not save or upload it.</FeedbackNotice> : null}</div>;
}
export const DocumentDropzone: Story = { render: () => <UploadExample /> };
export const DraggingDocument: Story = { render: () => <div className="family-doclocker max-w-xl"><FamilyDropzone dragging><Upload aria-hidden="true" /><span>Drop the example file here</span><small>Dragging state</small></FamilyDropzone></div> };
export const DisabledDropzone: Story = { render: () => <div className="family-doclocker max-w-xl"><FamilyDropzone disabled><Upload aria-hidden="true" /><span>Document selection unavailable</span><small>Disabled state</small></FamilyDropzone></div> };
function CollapseExample() { const [collapsed, setCollapsed] = useState(false); return <div className="relative h-32 max-w-xs border-r border-divider bg-workspace-bg p-6"><p className="text-sm text-text-secondary">{collapsed ? "Sidebar collapsed" : "Sidebar expanded"}</p><FamilyNavigationButton variant="collapse" aria-label={collapsed ? "Expand navigation" : "Collapse navigation"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><ChevronLeft aria-hidden="true" className={collapsed ? "rotate-180" : ""} /></FamilyNavigationButton></div>; }
export const NavigationCollapse: Story = { render: () => <CollapseExample /> };

export const StandaloneConnectionChoice: Story = { render: () => <FamilyChoiceButton selected>Selected connection</FamilyChoiceButton> };
export const DisabledConnectionChoice: Story = { render: () => <FamilyChoiceButton disabled selected={false}>Connection unavailable</FamilyChoiceButton> };
export const LongDropzone: Story = { render: () => <div className="max-w-xs"><FamilyDropzone><Upload aria-hidden="true" /><span>Choose a document with a longer descriptive label</span><small>The master keeps its layout without the document page wrapper.</small></FamilyDropzone></div> };
