import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Input as MasterInput, Select as MasterSelect, Textarea as MasterTextarea, Checkbox as MasterCheckbox, Radio as MasterRadio } from "../ui/input";
import { FormField as MasterField, FormIntro as MasterIntro, FormActions as MasterActions } from "../ui/form";
import { RecordListControls as MasterControls, RecordFilterField as MasterFilter, RecordSearchField as MasterSearch } from "../ui/record-list-controls";
import { Button } from "../ui/button";

const meta = { title: "Components/Fields and forms", tags: ["autodocs"], decorators: [(Story) => <div className="mx-auto max-w-3xl"><Story /></div>] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Input: Story = { render: () => <label className="block text-sm font-semibold text-heading">Record title<MasterInput className="mt-2" placeholder="Enter a title" /></label> };
export const DisabledInput: Story = { render: () => <MasterField label="Record title"><MasterInput disabled defaultValue="Unavailable field" /></MasterField> };
export const InvalidInput: Story = { render: () => <MasterField label="Email" required><MasterInput type="email" aria-invalid="true" aria-describedby="email-error" defaultValue="example" className="border-error" /></MasterField>, decorators: [(Story) => <><Story /><p id="email-error" className="mt-2 text-sm text-error">Enter a complete email address.</p></>] };
export const Select: Story = { render: () => <MasterField label="Record type"><MasterSelect defaultValue="all"><option value="all">All care records</option><option value="observations">Observations</option></MasterSelect></MasterField> };
export const DisabledSelect: Story = { render: () => <MasterField label="Record type"><MasterSelect disabled defaultValue="all"><option value="all">All care records</option></MasterSelect></MasterField> };
export const InvalidSelect: Story = { render: () => <><MasterField label="Record type" required><MasterSelect required defaultValue="" aria-invalid="true" aria-describedby="record-type-error" className="border-error"><option value="">Choose a record type</option><option value="observations">Observations</option></MasterSelect></MasterField><p id="record-type-error" className="mt-2 text-sm text-error">Choose a record type.</p></> };
export const Textarea: Story = { render: () => <MasterField label="Note"><MasterTextarea placeholder="Add a synthetic note" /></MasterField> };
export const Checkbox: Story = { render: () => <div className="space-y-3"><label className="flex min-h-11 items-center gap-3 text-sm text-heading"><MasterCheckbox defaultChecked />Optional reminders</label><label className="flex min-h-11 items-center gap-3 text-sm text-text-secondary"><MasterCheckbox disabled />Unavailable option</label></div> };
export const Radio: Story = { render: () => <fieldset><legend className="text-sm font-semibold text-heading">Layout preference</legend><label className="flex min-h-11 items-center gap-3 text-sm"><MasterRadio name="preview-layout" value="comfortable" defaultChecked />Comfortable</label><label className="flex min-h-11 items-center gap-3 text-sm"><MasterRadio name="preview-layout" value="compact" />Compact</label></fieldset> };
export const FormField: Story = { render: () => <div className="space-y-5"><MasterField label="Title" required><MasterInput required /></MasterField><MasterField label="Additional detail"><MasterTextarea /></MasterField></div> };
export const FormIntro: Story = { render: () => <MasterIntro /> };
export const FormActions: Story = { render: () => <MasterActions><Button>Save record</Button><Button variant="secondary">Cancel</Button></MasterActions> };
function Filters({ toolbar = false }: { toolbar?: boolean }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const names = ["Family observation", "Care team update", "Review preparation"].filter((item) => item.toLowerCase().includes(query.toLowerCase()));
  return <><MasterControls layout={toolbar ? "toolbar" : "grid"}><MasterSearch label="Search records" placeholder="Search by title" value={query} onChange={setQuery} /><MasterFilter label="Record type" value={filter} onChange={setFilter} options={[{ value: "all", label: "All records" }, { value: "notes", label: "Notes" }]} /></MasterControls><p role="status" className="mt-4 text-sm text-text-secondary">{names.length} matching records · {filter === "all" ? "All records" : "Notes"}</p>{names.map((name) => <p className="border-b border-divider py-4" key={name}>{name}</p>)}</>;
}
export const RecordListControls: Story = { render: () => <Filters /> };
export const Toolbar: Story = { render: () => <Filters toolbar /> };
export const RecordFilterField: Story = { render: () => <Filters /> };
export const RecordSearchField: Story = { render: () => <Filters /> };
