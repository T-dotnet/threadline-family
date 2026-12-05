import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Checkbox, Input, Radio, Select, Textarea } from "../../ui/input";
import { FormField } from "../../ui/form";
import { FamilyQuestionOption } from "../../ui/family/question-option";

const meta = { title: "Components/Fields and choices", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const TextField: Story = { render: () => <div className="max-w-md"><FormField label="What did you notice?"><Input placeholder="A moment from today" /></FormField></div> };
export const LongAnswer: Story = { render: () => <div className="max-w-xl"><FormField label="Your note"><Textarea placeholder="Write in your family's own words." /></FormField></div> };
export const Dropdown: Story = { render: () => <div className="max-w-md"><FormField label="Show updates"><Select defaultValue="all"><option value="all">All updates</option><option value="family">Family observations</option><option value="summary">Shared summaries</option></Select></FormField></div> };
export const DateField: Story = { render: () => <div className="max-w-md"><FormField label="Observation date"><Input type="date" defaultValue="2026-12-04" /></FormField></div> };
export const Error: Story = { render: () => <div className="max-w-md"><FormField label="Your note"><Input aria-invalid="true" aria-describedby="note-error" /></FormField><p id="note-error" className="mt-2 text-sm text-error">Add a note before saving.</p></div> };
export const Disabled: Story = { render: () => <div className="max-w-md"><FormField label="Saving your note"><Input disabled value="An example note" readOnly /></FormField></div> };
export const SelectionControls: Story = { render: () => <div className="space-y-4 text-sm"><label className="flex items-center gap-3"><Checkbox />Include original dates</label><label className="flex items-center gap-3"><Radio name="source" defaultChecked />Show all sources</label><label className="flex items-center gap-3"><Radio name="source" />Show family entries</label></div> };
function ChoiceExample() { const [choice, setChoice] = useState<number | null>(null); return <fieldset className="max-w-xl"><legend className="mb-5 font-serif text-2xl font-light text-heading">Choose an example response.</legend><div className="grid gap-3">{["First example", "Second example", "Third example"].map((label, index) => <FamilyQuestionOption key={label} selected={choice === index} onClick={() => setChoice(index)}>{label}</FamilyQuestionOption>)}</div></fieldset>; }
export const QuestionChoices: Story = { render: () => <ChoiceExample /> };
export const SelectedChoice: Story = { render: () => <div className="max-w-md"><FamilyQuestionOption selected>A selected response</FamilyQuestionOption></div> };
export const DisabledChoice: Story = { render: () => <div className="max-w-md"><FamilyQuestionOption selected={false} disabled>A disabled response</FamilyQuestionOption></div> };

export const RequiredField: Story = { render: () => <div className="max-w-md"><FormField label="Your note" required><Input required placeholder="A required example field" /></FormField></div> };
export const InvalidMultiline: Story = { render: () => <div className="max-w-xl"><FormField label="Your note" required><Textarea aria-invalid="true" aria-describedby="textarea-example-error" required /></FormField><p id="textarea-example-error" className="mt-2 text-sm text-error">Add a note before saving.</p></div> };
export const DisabledDropdown: Story = { render: () => <div className="max-w-md"><FormField label="Source"><Select disabled defaultValue="family"><option value="family">Family observation</option></Select></FormField></div> };
export const ReadOnlyField: Story = { render: () => <div className="max-w-md"><FormField label="Original reporter"><Input readOnly value="Family member" /></FormField></div> };
export const DisabledSelectionControls: Story = { render: () => <div className="space-y-4 text-sm"><label className="flex items-center gap-3"><Checkbox disabled defaultChecked />An existing choice</label><label className="flex items-center gap-3"><Checkbox disabled />An unavailable choice</label><label className="flex items-center gap-3"><Radio disabled defaultChecked name="disabled-source" />Selected source</label></div> };
export const LongChoice: Story = { render: () => <div className="max-w-md"><FamilyQuestionOption selected>An example response with enough words to show how the master wraps over several lines on a narrow screen.</FamilyQuestionOption></div> };

function SevenChoicesExample() {
  const [choice, setChoice] = useState<number | null>(null);
  const labels = ["First example response", "Second example response", "Third example response", "Fourth example response", "Fifth example response", "Sixth example response", "Seventh example response"];
  return <fieldset className="max-w-3xl"><legend className="mb-5 font-serif text-2xl text-heading">Choose one example response.</legend><div className="family-question-options">{labels.map((label, index) => <FamilyQuestionOption key={label} selected={choice === index} onClick={() => setChoice(index)}>{label}</FamilyQuestionOption>)}</div></fieldset>;
}
export const SevenOrderedChoices: Story = { render: () => <SevenChoicesExample /> };
export const SelectedDisabledChoice: Story = { render: () => <div className="max-w-md"><FamilyQuestionOption selected disabled>A previously selected response while saving</FamilyQuestionOption></div> };
