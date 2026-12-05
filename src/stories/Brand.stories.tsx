import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThreadlineLogo as MasterLogo } from "../ui/brand";
import { ThreadLine as MasterLine, ThreadMark as MasterMark } from "../ui/thread-line";
import type { ThreadContribution } from "../domain/thread-experience";

const contributions: ThreadContribution[] = ["parent", "child", "school", "clinician"].map((role, index) => ({ id: `preview-${index}`, patientId: "preview", role: role as ThreadContribution["role"], label: "Synthetic contribution", date: "2026-12-02", originSystem: "monitor" }));
const meta = { title: "Components/Brand and thread", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const ThreadlineLogo: Story = { render: () => <MasterLogo className="w-48" /> };
export const InverseLogo: Story = { render: () => <div className="bg-heading p-6"><MasterLogo inverse className="w-48" /></div> };
export const ThreadLine: Story = { render: () => <div className="max-w-3xl"><MasterLine contributions={contributions} /><p className="mt-3 text-sm text-text-secondary">Contribution marks show recorded items. Shape and spacing do not represent clinical progress.</p></div> };
export const ThreadMark: Story = { render: () => <MasterMark contribution={contributions[0]} /> };
export const EmptyThread: Story = { render: () => <MasterLine contributions={[]} /> };
export const NewContribution: Story = { render: () => <MasterLine contributions={contributions} newContributionId="preview-3" /> };
