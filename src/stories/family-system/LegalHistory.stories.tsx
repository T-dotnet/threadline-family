import type { Meta, StoryObj } from "@storybook/react-vite";
import { LegalCentre } from "../../app/LegalCentre";
const meta = { title: "Patterns/Legal history cards", component: LegalCentre, tags: ["autodocs"] } satisfies Meta<typeof LegalCentre>;
export default meta;
type Story = StoryObj<typeof meta>;
export const HistoryDetails: Story = { args: { onOpenDocument: () => undefined, presentation: "tabs", showHeader: false }, render: (args) => <div className="family-workspace" style={{ display: "block", minHeight: 0 }}><LegalCentre {...args} /></div> };
