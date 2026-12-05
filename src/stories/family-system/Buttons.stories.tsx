import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ArrowRight, BookOpen, MessageCircle, Plus } from "lucide-react";
import { Button, ButtonLink } from "../../ui/button";
import { FamilyIconButton, FamilyIconLink } from "../../ui/family/icon-button";

const meta = { title: "Components/Buttons", component: Button, tags: ["autodocs"], args: { children: "Continue", variant: "mint", disabled: false, isLoading: false }, argTypes: { variant: { control: "select", options: ["mint", "primary", "muted", "outline", "white", "slate", "ghost", "link", "danger"] } } } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Mint: Story = {};
export const Primary: Story = { args: { variant: "primary" } };
export const Muted: Story = { args: { variant: "muted", children: "Maybe later" } };
export const Outline: Story = { args: { variant: "outline", children: "View details" } };
export const White: Story = { args: { variant: "white" } };
export const Slate: Story = { args: { variant: "slate" } };
export const Ghost: Story = { args: { variant: "ghost", children: "All questionnaires" } };
export const Link: Story = { args: { variant: "link", children: "Read more" } };
export const Destructive: Story = { args: { variant: "danger", children: "Discard changes" } };
export const Disabled: Story = { args: { disabled: true } };
export const Loading: Story = { args: { isLoading: true, children: "Saving..." } };
export const WithIcon: Story = { args: { children: <>Add a note<Plus className="size-4" aria-hidden="true" /></> } };
export const FullWidth: Story = { args: { fullWidth: true, children: <>Continue<ArrowRight className="size-4" aria-hidden="true" /></> } };
export const NavigationLink: Story = { render: () => <ButtonLink href="http://127.0.0.1:5195/?view=family" variant="mint">Open family workspace<ArrowRight className="size-4" aria-hidden="true" /></ButtonLink> };
function IconExample() { const [badge, setBadge] = useState(true); return <div className="flex gap-3"><FamilyIconButton label="Toggle notification badge" hasBadge={badge} onClick={() => setBadge(!badge)}><MessageCircle aria-hidden="true" /></FamilyIconButton><FamilyIconLink label="Open the reference style guide" href="https://threadline-nav-5-4a.vercel.app/style-guide"><BookOpen aria-hidden="true" /></FamilyIconLink></div>; }
export const IconControls: Story = { render: () => <IconExample /> };
export const Default: Story = { args: { variant: undefined, children: "Default action" } };
export const Brand: Story = { args: { variant: "brand" } };
export const Secondary: Story = { args: { variant: "secondary", children: "Secondary action" } };
export const DisabledIcon: Story = { render: () => <FamilyIconButton label="Notifications unavailable" disabled><MessageCircle aria-hidden="true" /></FamilyIconButton> };
export const LongLabel: Story = { args: { children: "An example action label that can wrap when space is limited" }, decorators: [Story => <div className="max-w-xs"><Story /></div>] };

export const PresentationRecipes: Story = { render: () => <div className="flex flex-wrap items-start gap-6">{(["standard", "questionnaire", "questionnaire-start", "caption", "compact", "strength-link", "insight-link"] as const).map(presentation => <Button key={presentation} presentation={presentation} variant="secondary">{presentation}</Button>)}</div> };
export const StrengthAction: Story = { render: () => <div className="max-w-sm"><Button presentation="strength-add" variant="ghost"><span className="family-picture-action-icon"><Plus aria-hidden="true" /></span><span className="family-strength-add-title">Add a strength</span><small>Share an interest, a moment or something going well.</small></Button></div> };
