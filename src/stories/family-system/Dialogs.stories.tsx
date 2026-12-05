import { beforeAppNavigation } from "../../app/app-navigation";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button } from "../../ui/button";
import { FormField, FormIntro } from "../../ui/form";
import { Input, Textarea } from "../../ui/input";
import { Modal, ModalActions } from "../../ui/modal";
import { FeedbackNotice } from "../../ui/save-feedback";

const meta = { title: "Components/Protected dialogs", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
function DialogExample({ dirty = false, busy = false, error = false }: { dirty?: boolean; busy?: boolean; error?: boolean }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  return <><Button onClick={() => { setSaved(false); setOpen(true); }}>Open {busy ? "busy" : dirty ? "unsaved" : error ? "error" : "editing"} dialog</Button>{saved ? <FeedbackNotice tone="success">The isolated example was saved.</FeedbackNotice> : null}{open ? <Modal title="Keep a family note" context="Component example" description="Exercise the same focus, dismissal and unsaved-change protection used by the app." onClose={() => setOpen(false)} dirty={dirty || undefined} busy={busy}><div className="space-y-5"><FormIntro /><FormField label="Title" required><Input disabled={busy} placeholder="An everyday moment" /></FormField><FormField label="Your note"><Textarea disabled={busy} defaultValue={dirty ? "An unsaved example note" : ""} placeholder="Type here, then try closing the dialog." /></FormField>{error ? <FeedbackNotice tone="error">This example could not be saved. Your input stays in the dialog.</FeedbackNotice> : null}{busy ? <FeedbackNotice>Saving the example. Dismissal is paused until saving finishes.</FeedbackNotice> : null}</div><ModalActions busy={busy}><Button disabled={busy} onClick={() => { setSaved(true); setOpen(false); }}>Save example</Button></ModalActions></Modal> : null}</>;
}
export const Editing: Story = { render: () => <DialogExample /> };
export const UnsavedChanges: Story = { render: () => <DialogExample dirty /> };
export const Busy: Story = { render: () => <DialogExample busy /> };
export const SaveError: Story = { render: () => <DialogExample error /> };

function RetainedReplyExample() {
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState("");
  return <><Button onClick={() => setOpen(true)}>Open retained reply</Button>{open ? <Modal title="Care conversation" context="Isolated component example" description="Navigation retains this reply in the caller. Closing still asks before discarding it." dirty={Boolean(reply)} preserveDraftOnNavigate onNavigateAway={() => setOpen(false)} onClose={() => { setReply(""); setOpen(false); }}><FormField label="Reply"><Textarea value={reply} onChange={(event) => setReply(event.target.value)} /></FormField><Button variant="ghost" onClick={() => window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))}>Preview in-app navigation</Button><ModalActions cancelLabel="Close" /></Modal> : null}</>;
}
export const RetainedReply: Story = { render: () => <RetainedReplyExample /> };
