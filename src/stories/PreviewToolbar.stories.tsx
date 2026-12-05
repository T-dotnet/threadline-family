import type { Meta, StoryObj } from "@storybook/react-vite";
import { PreviewToolbar } from "../ui/preview-toolbar";
import { ButtonLink } from "../ui/button";
const meta = { title: "Components/Preview toolbar", component: PreviewToolbar, parameters: { layout: "fullscreen" } } satisfies Meta<typeof PreviewToolbar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Checkpoint: Story = { args: { title: "Feature parity checkpoint · 5188", description: "Synthetic fixtures. No live database.", children: <ButtonLink variant="ghost" href="http://127.0.0.1:5188/">Open preview</ButtonLink> } };
