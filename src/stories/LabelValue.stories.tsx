import type { Meta, StoryObj } from "@storybook/react-vite";
import { LabelValue, LabelValueList } from "../ui/label-value";

const meta = {
  title: "Components/Label and value",
  component: LabelValue,
  tags: ["autodocs"],
  args: { label: "Latest update", children: "3 mornings" },
  decorators: [(Story) => <div className="max-w-xl"><Story /></div>],
  render: (args) => <dl><LabelValue {...args} /></dl>,
} satisfies Meta<typeof LabelValue>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Date: Story = { args: { label: "Recorded", children: <time dateTime="2026-12-01">1 Dec 2026</time> } };
export const Note: Story = { args: { label: "Note", children: "A synthetic note with enough context to wrap naturally on a narrow screen.\nA second line stays part of the same recorded value." } };
export const Zero: Story = { args: { label: "Latest update", children: 0 } };
export const GoalUpdate: Story = { render: () => <dl className="flex flex-wrap gap-x-6 gap-y-4">
  <LabelValue label="Latest update">3 mornings</LabelValue>
  <LabelValue label="Recorded"><time dateTime="2026-12-01">1 Dec 2026</time></LabelValue>
  <LabelValue label="Note" className="basis-full">Progress recorded as a count of mornings.</LabelValue>
</dl> };

export const Metric: Story = { render: () => <LabelValueList><LabelValue label="Latest score" variant="metric" detail="Collected 1 Dec 2026">0</LabelValue><LabelValue label="Source" detail="Synthetic component example">Recorded in Threadline</LabelValue></LabelValueList> };
export const DataGrid: Story = { render: () => <LabelValueList columns={3}>{[["Instrument", "SWAN"], ["Version", "phenx-px121502"], ["Source", "Recorded in Threadline"]].map(([label, value]) => <LabelValue key={label} label={label}>{value}</LabelValue>)}</LabelValueList> };
