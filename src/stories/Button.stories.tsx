import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { Button, ButtonLink as MasterButtonLink } from "../ui/button";

const meta = {
  title: "Components/Button", component: Button, tags: ["autodocs"],
  args: { children: "Save changes", variant: "brand", disabled: false },
  argTypes: { variant: { control: "select", options: ["brand", "secondary", "ghost", "link", "danger"] } },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Primary: Story = {};
export const Secondary: Story = { args: { variant: "secondary" } };
export const Ghost: Story = { args: { variant: "ghost" } };
export const Link: Story = { args: { variant: "link", children: "View details" }, render: (args) => <p className="text-sm leading-6"><Button {...args} /></p> };
export const Destructive: Story = { args: { variant: "danger", children: "Remove record" } };
export const Disabled: Story = { args: { disabled: true } };
export const Saving: Story = { args: { disabled: true, "aria-busy": true, children: "Saving…" } };
export const WithIcon: Story = { args: { children: <><Plus className="size-4" aria-hidden="true" />Add care record</> } };
export const FullWidth: Story = { args: { fullWidth: true } };
export const ButtonLink: Story = { render: () => <div className="flex flex-wrap gap-3"><MasterButtonLink href="#source">Open source</MasterButtonLink><Button variant="secondary">Share with family</Button></div> };
