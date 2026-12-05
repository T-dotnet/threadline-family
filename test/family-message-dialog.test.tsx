import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { CareCommunication } from "../src/app/FamilyClinicianPanels";
import { beforeAppNavigation } from "../src/app/app-navigation";

let hook: any;
let accountNumber = 0;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

function thread(id: string, patientId: string, subject: string, status = "open") {
  return { id, patientId, subject, status, communicationType: "care_coordination", createdBy: "clinician-maya", closedBy: status === "closed" ? "clinician-maya" : null, closedAt: status === "closed" ? "2026-12-04T02:00:00Z" : null, createdAt: "2026-12-03T01:00:00Z", updatedAt: "2026-12-04T01:00:00Z" };
}

beforeEach(() => {
  const state: any = structuredClone(initialDemoState);
  state.patients.push({ ...state.patients[0], id: "another-child", givenName: "Alex" });
  state.careCommunicationThreads = [
    thread("morning-thread", "patient-priya", "Morning conversation"),
    thread("school-thread", "patient-priya", "School conversation"),
    thread("closed-thread", "patient-priya", "Earlier conversation", "closed"),
    thread("other-child-thread", "another-child", "Alex's conversation"),
  ];
  state.careCommunicationEntries = [
    { id: "morning-original", threadId: "morning-thread", patientId: "patient-priya", authorId: "clinician-maya", authorRole: "clinician", body: "The original morning message.", createdAt: "2026-12-03T01:25:00Z" },
    { id: "school-original", threadId: "school-thread", patientId: "patient-priya", authorId: "clinician-maya", authorRole: "clinician", body: "The original school message.", createdAt: "2026-12-03T03:45:00Z" },
    { id: "closed-original", threadId: "closed-thread", patientId: "patient-priya", authorId: "clinician-maya", authorRole: "clinician", body: "This earlier exchange remains available.", createdAt: "2026-12-02T01:00:00Z" },
    { id: "other-child-original", threadId: "other-child-thread", patientId: "another-child", authorId: "clinician-maya", authorRole: "clinician", body: "Another child's original message.", createdAt: "2026-12-03T02:00:00Z" },
  ];
  state.messageReadReceipts = [];
  hook = {
    state, user: { ...state.users.find((item: any) => item.role === "family"), id: `message-dialog-account-${++accountNumber}`, status: "active" },
    markCareCommunicationRead: vi.fn().mockResolvedValue(undefined),
    replyCareCommunication: vi.fn().mockResolvedValue(undefined),
    closeCareCommunication: vi.fn().mockResolvedValue(undefined),
  };
});
afterEach(() => vi.restoreAllMocks());

function openConversation(subject = "Morning conversation") {
  const trigger = screen.getByRole("button", { name: `Open conversation: ${subject}` });
  fireEvent.click(trigger);
  return { trigger, dialog: screen.getByRole("dialog", { name: subject }) };
}

describe("Family care conversation dialog", () => {
  it("opens only the selected conversation in the shared modal and preserves its original entries", () => {
    render(<CareCommunication patientId="patient-priya" showReadState />);
    const trigger = screen.getByRole("button", { name: "Open conversation: Morning conversation" });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByText("The original morning message.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open conversation: Alex's conversation" })).not.toBeInTheDocument();
    const { dialog } = openConversation();
    expect(dialog).toHaveAttribute("data-ui", "modal");
    const sender = within(dialog).getByRole("heading", { name: "Dr Maya Chen", level: 3 });
    expect(sender).toHaveFocus();
    expect(within(dialog).getByRole("textbox", { name: "Reply" })).not.toHaveFocus();
    expect(within(dialog).getByText("The original morning message.")).toBeVisible();
    expect(dialog.querySelector('time[datetime="2026-12-03T01:25:00Z"]')).not.toBeNull();
    expect(dialog).toHaveTextContent(/clinician/i);
    expect(within(dialog).queryByText("The original school message.")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("Another child's original message.")).not.toBeInTheDocument();
    expect(hook.markCareCommunicationRead).not.toHaveBeenCalled();
    const footer = within(dialog.querySelector<HTMLElement>('[data-ui="modal-actions"]')!);
    expect(footer.getByRole("button", { name: "Close" })).toBeVisible();
    expect(footer.getByRole("button", { name: "Close thread" })).toBeVisible();
    const save = footer.getByRole("button", { name: "Save reply" }) as HTMLButtonElement;
    expect(save.form).toBe(within(dialog).getByRole("textbox", { name: "Reply" }).closest("form"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Close conversation" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it.each([
    ["missing", "clinician", "Clinician"],
    ["blank", "family", "Family"],
  ])("uses the recorded role when the sender name is %s and keeps the original entry readable", (nameState, authorRole, roleLabel) => {
    const entry = hook.state.careCommunicationEntries.find((item: any) => item.id === "morning-original");
    entry.authorRole = authorRole;
    entry.body = "The original message.\nA second line with the family's wording.";
    if (nameState === "missing") entry.authorId = "sender-not-in-user-list";
    else hook.state.users.find((item: any) => item.id === entry.authorId).displayName = "   ";
    render(<CareCommunication patientId="patient-priya" showReadState />);
    const { dialog } = openConversation();
    const message = within(dialog).getByRole("article", { name: roleLabel });
    expect(within(message).getByRole("heading", { name: roleLabel, level: 3 })).toHaveFocus();
    expect(within(message).getAllByText(roleLabel, { exact: true })).toHaveLength(1);
    expect(message.querySelector('[data-ui="record-text"]')?.textContent).toBe(entry.body);
    expect(message.querySelector('time[datetime="2026-12-03T01:25:00Z"]')).not.toBeNull();
    expect(within(dialog).getByRole("textbox", { name: "Reply" })).toHaveValue("");
    expect(hook.markCareCommunicationRead).not.toHaveBeenCalled();
  });

  it("marks a conversation read only through the explicit action and keeps failure retry available", async () => {
    hook.markCareCommunicationRead.mockRejectedValueOnce(new Error("Synthetic receipt failure"));
    render(<CareCommunication patientId="patient-priya" showReadState />);
    const { dialog } = openConversation();
    expect(hook.markCareCommunicationRead).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as read" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("could not be marked as read");
    expect(within(dialog).getByText("Unread")).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as read" }));
    await waitFor(() => expect(hook.markCareCommunicationRead).toHaveBeenCalledTimes(2));
    expect(hook.markCareCommunicationRead).toHaveBeenNthCalledWith(1, "morning-thread");
    expect(hook.markCareCommunicationRead).toHaveBeenNthCalledWith(2, "morning-thread");
  });

  it("protects an unfinished reply through Close, Keep editing and confirmed discard", () => {
    render(<CareCommunication patientId="patient-priya" showReadState />);
    const { dialog, trigger } = openConversation();
    const input = within(dialog).getByRole("textbox", { name: "Reply" });
    input.focus();
    fireEvent.change(input, { target: { value: "An unfinished family reply" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
    expect(hook.replyCareCommunication).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(input).toHaveValue("An unfinished family reply");
    expect(input).toHaveFocus();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close conversation" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(hook.closeCareCommunication).not.toHaveBeenCalled();
    const reopened = openConversation().dialog;
    expect(within(reopened).getByRole("textbox", { name: "Reply" })).toHaveValue("");
  });

  it("locks duplicate submission and dismissal during a save, then retains the failed reply for retry", async () => {
    let rejectSave!: (reason: Error) => void;
    hook.replyCareCommunication.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectSave = reject; }));
    render(<CareCommunication patientId="patient-priya" showReadState />);
    const { dialog } = openConversation();
    const input = within(dialog).getByRole("textbox", { name: "Reply" });
    fireEvent.change(input, { target: { value: "Please keep this reply if saving fails" } });
    fireEvent.submit(input.closest("form")!);
    fireEvent.submit(input.closest("form")!);
    expect(hook.replyCareCommunication).toHaveBeenCalledExactlyOnceWith("morning-thread", "Please keep this reply if saving fails");
    expect(input).toBeDisabled();
    expect(dialog).toHaveAttribute("aria-busy", "true");
    for (const name of ["Close conversation", "Close", "Close thread", "Saving reply..."]) expect(within(dialog).getByRole("button", { name })).toBeDisabled();
    const navigating = new Event(beforeAppNavigation, { cancelable: true });
    window.dispatchEvent(navigating);
    expect(navigating.defaultPrevented).toBe(true);
    await act(async () => rejectSave(new Error("Synthetic save failure")));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Your text is still here");
    expect(input).toHaveValue("Please keep this reply if saving fails");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save reply" }));
    await waitFor(() => expect(hook.replyCareCommunication).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(input).toHaveValue(""));
  });

  it("keeps a closed conversation readable without exposing reply or close-thread actions", () => {
    render(<CareCommunication patientId="patient-priya" showReadState />);
    const { dialog } = openConversation("Earlier conversation");
    expect(within(dialog).getByText("This earlier exchange remains available.")).toBeVisible();
    expect(within(dialog).queryByRole("textbox", { name: "Reply" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Save reply" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Close thread" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeVisible();
    expect(hook.replyCareCommunication).not.toHaveBeenCalled();
    expect(hook.closeCareCommunication).not.toHaveBeenCalled();
  });

  it("retains a reply through accepted navigation and scopes drafts by conversation, child and account", () => {
    const view = render(<CareCommunication patientId="patient-priya" showReadState />);
    let dialog = openConversation().dialog;
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Reply" }), { target: { value: "Priya's morning reply" } });
    function navigateAway() {
      let allowed = false;
      act(() => { allowed = window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true })); });
      expect(allowed).toBe(true);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    }
    navigateAway();
    dialog = openConversation("School conversation").dialog;
    expect(within(dialog).getByRole("textbox", { name: "Reply" })).toHaveValue("");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close conversation" }));
    view.rerender(<CareCommunication patientId="another-child" showReadState />);
    dialog = openConversation("Alex's conversation").dialog;
    expect(within(dialog).getByRole("textbox", { name: "Reply" })).toHaveValue("");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Reply" }), { target: { value: "Alex's separate reply" } });
    navigateAway();
    view.rerender(<CareCommunication patientId="patient-priya" showReadState />);
    dialog = openConversation().dialog;
    expect(within(dialog).getByRole("textbox", { name: "Reply" })).toHaveValue("Priya's morning reply");
    navigateAway();
    const firstAccount = hook.user;
    hook.user = { ...hook.user, id: `${firstAccount.id}-other-account` };
    view.rerender(<CareCommunication patientId="patient-priya" showReadState />);
    dialog = openConversation().dialog;
    expect(within(dialog).getByRole("textbox", { name: "Reply" })).toHaveValue("");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close conversation" }));
    hook.user = firstAccount;
    view.rerender(<CareCommunication patientId="patient-priya" showReadState />);
    dialog = openConversation().dialog;
    expect(within(dialog).getByRole("textbox", { name: "Reply" })).toHaveValue("");
  });
  it("does not reopen a stale conversation when returning to a previous child or account", () => {
    const view = render(<CareCommunication patientId="patient-priya" showReadState />);
    openConversation();
    view.rerender(<CareCommunication patientId="another-child" showReadState />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    view.rerender(<CareCommunication patientId="patient-priya" showReadState />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    openConversation();
    const original = hook.user;
    hook.user = { ...original, id: `${original.id}-next` };
    view.rerender(<CareCommunication patientId="patient-priya" showReadState />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    hook.user = original;
    view.rerender(<CareCommunication patientId="patient-priya" showReadState />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

});
