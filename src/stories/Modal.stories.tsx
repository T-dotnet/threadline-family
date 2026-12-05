import type { Meta, StoryObj } from "@storybook/react-vite";
import { useId, useState, type FormEvent } from "react";
import { Modal, ModalActions } from "../ui/modal";
import { Button } from "../ui/button";
import { Input, Textarea } from "../ui/input";
import { FormField } from "../ui/form";

const meta = { title: "Components/Modal", tags: ["autodocs"], parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
function ModalExample({ initiallyOpen = false, busy = false, long = false, fail = false }: { initiallyOpen?: boolean; busy?: boolean; long?: boolean; fail?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const formId = useId();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (fail) { setError("This preview could not save. Your note is still here; try again."); return; }
    setSaved(true); setOpen(false);
  }
  return <div className="p-6"><Button onClick={() => { setOpen(true); setSaved(false); setError(""); }}>Open editing dialog</Button>{saved ? <p role="status" className="mt-4">Synthetic preview saved locally.</p> : null}{open ? <Modal title="Add a note" context="Synthetic component preview" description="The header and one action footer stay in place while the form scrolls." busy={busy} onClose={() => setOpen(false)}><form id={formId} onSubmit={submit} className="space-y-5"><FormField label="Title" required><Input name="title" required disabled={busy} /></FormField><FormField label="Note"><Textarea name="note" disabled={busy} /></FormField>{long ? Array.from({ length: 8 }, (_, index) => <FormField key={index} label={`Additional context ${index + 1}`}><Textarea disabled={busy} /></FormField>) : null}{error ? <p role="alert" className="text-sm text-error">{error}</p> : null}<ModalActions busy={busy}><Button type="submit" form={formId} disabled={busy} isLoading={busy}>Save note</Button></ModalActions></form></Modal> : null}</div>;
}
export const Closed: Story = { render: () => <ModalExample /> };
export const Editing: Story = { render: () => <ModalExample initiallyOpen /> };
export const Busy: Story = { render: () => <ModalExample initiallyOpen busy /> };
export const LongForm: Story = { render: () => <ModalExample initiallyOpen long /> };
export const SaveError: Story = { render: () => <ModalExample initiallyOpen fail /> };
export const ReadOnly: Story = { render: () => { const [open, setOpen] = useState(true); return open ? <Modal title="About this record" dirty={false} onClose={() => setOpen(false)}><p className="text-sm text-text-secondary">Read-only dialogs use the same shell and a single Close action.</p></Modal> : <Button onClick={() => setOpen(true)}>Open record details</Button>; } };
