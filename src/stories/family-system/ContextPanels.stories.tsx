import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowRight, Plus, ShieldCheck, Target } from "lucide-react";
import { useState } from "react";
import { Button } from "../../ui/button";
import { FamilyPictureAction } from "../../ui/family";
import { FamilyContextPanel } from "../../ui/family/context-panel";
import { FeedbackNotice } from "../../ui/save-feedback";

const meta = {
  title: "Components/Family context panels",
  component: FamilyContextPanel,
  args: { label: "Family context", children: "An introduction for this example family's workspace." },
  tags: ["autodocs"],
  parameters: { docs: { description: { component: "The shared introduction for Key synthesis, The long view and How we prioritise. Narrative, optional source, rings and responsive spacing come from one master. Examples are synthetic." } } },
} satisfies Meta<typeof FamilyContextPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

function SummaryExample() {
  const [opened, setOpened] = useState(false);
  return <><FamilyContextPanel label="The long view" source={<><ShieldCheck aria-hidden="true" />Family summary shared <time dateTime="2026-12-01">1 Dec 2026</time></>}
    action={<Button variant="secondary" onClick={() => setOpened(true)}>Read shared summary<ArrowRight className="size-4" aria-hidden="true" /></Button>}>
    Look back at the shared reviews for this example family, with original dates and agreed next steps kept together.
  </FamilyContextPanel>{opened ? <FeedbackNotice>The shared summary action was chosen.</FeedbackNotice> : null}</>;
}

export const SharedSummary: Story = { render: () => <SummaryExample /> };
export const KeySynthesis: Story = { args: { label: "Key synthesis", children: "There are no questionnaires or tasks to complete for this example family right now. Keep everyday observations together at your own pace.", action: <Button variant="secondary">View your story<ArrowRight className="size-4" aria-hidden="true" /></Button> } };
export const WithoutSharedSummary: Story = { args: { label: "The long view", children: "Approved summaries will appear here when your care team shares them.", source: <><ShieldCheck aria-hidden="true" />Shared summaries from your care team</> } };
export const Priorities: Story = { args: { label: "How we prioritise", children: "Keep your family's new and in-progress goals in view. Dated updates show what has been recorded.", source: <><Target aria-hidden="true" />Your family's goals and dated updates</>, actionPlacement: "aside", action: <FamilyPictureAction icon={Plus} label="Set a goal" description="What matters to your family" /> } };
export const NarrowWithLongContent: Story = { render: () => <div className="max-w-xs"><FamilyContextPanel label="The long view" source={<><ShieldCheck aria-hidden="true" />An example shared summary with its original source retained</>}
  action={<Button variant="secondary">Read shared summary<ArrowRight className="size-4" aria-hidden="true" /></Button>}>
  A longer family introduction can wrap naturally across several lines. Its source and action remain separate and readable when the available space is narrow.
  </FamilyContextPanel></div> };

export const NarrativeLayouts: Story = { render: () => <div className="space-y-8">{(["picture", "update", "summary"] as const).map(variant => <FamilyContextPanel key={variant} variant={variant} label="Shared narrative" source="Original date and source" description={variant === "update" ? "A synthetic update description." : undefined} action={<Button variant="secondary">View details</Button>}>This example shows the shared narrative anatomy with its explicit layout.</FamilyContextPanel>)}</div> };
