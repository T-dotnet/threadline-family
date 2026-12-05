import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Clock3 } from "lucide-react";
import { Badge } from "../../ui/badge";
import { FamilyProgressBar, FamilyProgressRing } from "../../ui/family/progress";

const meta = { title: "Components/Status and progress", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const StatusPills: Story = { render: () => <div className="family-questionnaires flex flex-wrap gap-3"><Badge className="family-questionnaire-history-status">Not started</Badge><Badge className="family-questionnaire-history-status" tone="neutral"><Clock3 className="size-3" aria-hidden="true" />In progress</Badge><Badge className="family-questionnaire-history-status" tone="success"><Check className="size-3" aria-hidden="true" />Completed</Badge><Badge tone="warning">Overdue</Badge><Badge tone="error">Save failed</Badge></div> };
export const ProgressRings: Story = { render: () => <div className="flex flex-wrap items-center gap-8"><FamilyProgressRing percent={0} label="No responses yet" /><FamilyProgressRing percent={50} label="Half the responses recorded" /><FamilyProgressRing percent={100} label="All responses recorded" /><FamilyProgressRing percent={null} label="Question count is unavailable" /></div> };
export const ProgressBars: Story = { render: () => <div className="max-w-xl space-y-8">{[0, 5, 10].map((value) => <div key={value}><p className="mb-3 text-sm text-text-secondary">{value} of 10 completed</p><FamilyProgressBar value={value} max={10} label="Example completion" /></div>)}</div> };
export const UnknownTotal: Story = { render: () => <div className="max-w-xl"><p className="mb-3 text-sm text-text-secondary">No total is available yet.</p><FamilyProgressBar value={0} max={0} label="Completion total is unavailable" /></div> };

export const ProgressPresentations: Story = { render: () => <div className="max-w-xl space-y-8">{(["standard", "preparation", "overview"] as const).map(presentation => <FamilyProgressBar key={presentation} presentation={presentation} value={40} label={`${presentation} progress`} />)}<FamilyProgressRing presentation="questionnaire" percent={50} label="Half the questionnaire recorded" /></div> };
