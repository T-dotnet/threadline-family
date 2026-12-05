import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { initialDemoState } from "../src/data/fixtures";
import { FamilyObservationForm } from "../src/app/StoryRecord";
import { CareCommunication } from "../src/app/FamilyClinicianPanels";
import { beforeAppNavigation } from "../src/app/app-navigation";

let hook: any;
let accountNumber = 0;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/feature-flags", () => ({ featureFlags: { threadChapters: true } }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

beforeEach(() => {
  window.history.replaceState(null, "", "/#/home");
  const state = structuredClone(initialDemoState);
  state.careCommunicationThreads = [{ id: "family-thread", patientId: "patient-priya", subject: "Family conversation", communicationType: "care_coordination", status: "open", createdBy: "clinician-maya", closedBy: null, closedAt: null, createdAt: "2026-12-04T00:00:00Z", updatedAt: "2026-12-04T00:00:00Z" }];
  state.careCommunicationEntries = [];
  hook = {
    state, user: { ...state.users.find((item) => item.role === "family"), id: `draft-account-${++accountNumber}`, status: "active" }, loading: false,
    store: { accessiblePatients: () => state.patients, patientForUser: (_: unknown, id: string) => state.patients.find((item) => item.id === id) },
    recordObservation: vi.fn().mockResolvedValue(undefined), recordStrength: vi.fn().mockResolvedValue(undefined),
    replyCareCommunication: vi.fn().mockResolvedValue(undefined), closeCareCommunication: vi.fn().mockResolvedValue(undefined),
    createCareCommunication: vi.fn().mockResolvedValue("new-thread"),
  };
});

function openReply() {
  fireEvent.click(screen.getByRole("button", { name: "Open conversation: Family conversation" }));
  return screen.getByRole("textbox", { name: "Reply" });
}

describe("Family inline drafts", () => {
  it("restores note text, type and date after visiting Settings and returning", async () => {
    window.history.replaceState(null, "", "/#/family/patient-priya/reviews");
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a note" }));
    fireEvent.change(await screen.findByLabelText("What did you notice?"), { target: { value: "Keep this family moment" } });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "strength" } });
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    await screen.findByRole("heading", { name: "Settings" });
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Family views" })).getByRole("link", { name: "Reviews" }));
    fireEvent.click(await screen.findByRole("button", { name: "Add a note" }));
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("Keep this family moment");
    expect(screen.getByLabelText("Type")).toHaveValue("strength");
    expect(screen.getByLabelText("Date")).toHaveValue("2026-12-01");
    fireEvent.click(screen.getByRole("button", { name: "Add to Priya's Thread" }));
    await screen.findByText("Added to Priya's Thread.");
    const afterSave = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(afterSave);
    expect(afterSave.defaultPrevented).toBe(false);
  });

  it("retains a reply after visiting Resources and returning to Messages", async () => {
    window.history.replaceState(null, "", "/#/family/patient-priya/sharing/messages");
    render(<App />);
    await screen.findByText("Family conversation", { exact: true });
    fireEvent.change(openReply(), { target: { value: "A question to keep" } });
    fireEvent.click(screen.getByRole("link", { name: "Open family resources" }));
    await screen.findByRole("heading", { name: "Resources" });
    fireEvent.click(within(screen.getByRole("navigation", { name: "Family views" })).getByRole("link", { name: /Care team/ }));
    await screen.findByRole("heading", { name: "Messages" });
    openReply();
    expect(screen.getByRole("textbox", { name: "Reply" })).toHaveValue("A question to keep");
    fireEvent.click(screen.getByRole("button", { name: "Save reply" }));
    await screen.findByText("Reply saved to this care conversation.");
    expect(screen.getByRole("textbox", { name: "Reply" })).toHaveValue("");
  });

  it("keeps a note until cancellation is explicitly confirmed", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<FamilyObservationForm patientId="patient-priya" childName="Priya" embedded />);
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    fireEvent.change(screen.getByLabelText("What did you notice?"), { target: { value: "Do not lose this note" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("Do not lose this note");
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("");
    confirm.mockRestore();
  });

  it("isolates note drafts by child and account", () => {
    const view = render(<FamilyObservationForm patientId="patient-priya" childName="Priya" embedded open />);
    fireEvent.change(screen.getByLabelText("What did you notice?"), { target: { value: "Priya's private draft" } });
    view.rerender(<FamilyObservationForm patientId="another-child" childName="Alex" embedded open />);
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("");
    view.rerender(<FamilyObservationForm patientId="patient-priya" childName="Priya" embedded open />);
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("Priya's private draft");
    const previousAccount = hook.user;
    hook.user = { ...hook.user, id: "different-family-account" };
    view.rerender(<FamilyObservationForm patientId="patient-priya" childName="Priya" embedded open />);
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("");
    hook.user = previousAccount;
    view.rerender(<FamilyObservationForm patientId="patient-priya" childName="Priya" embedded open />);
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("");
  });

  it("locks duplicate replies and navigation during saving, then retains a failed reply", async () => {
    let fail!: (cause: Error) => void;
    hook.replyCareCommunication.mockReturnValue(new Promise((_resolve, reject) => { fail = reject; }));
    render(<CareCommunication patientId="patient-priya" showReadState />);
    const input = openReply();
    fireEvent.change(input, { target: { value: "Retry my question" } });
    fireEvent.submit(input.closest("form")!);
    fireEvent.submit(input.closest("form")!);
    expect(hook.replyCareCommunication).toHaveBeenCalledExactlyOnceWith("family-thread", "Retry my question");
    expect(input).toBeDisabled();
    expect(screen.getByRole("button", { name: "Saving reply..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close thread" })).toBeDisabled();
    const navigation = new Event(beforeAppNavigation, { cancelable: true });
    window.dispatchEvent(navigation);
    expect(navigation.defaultPrevented).toBe(true);
    await act(async () => fail(new Error("Synthetic failure")));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your text is still here");
    expect(input).toHaveValue("Retry my question");
    expect(screen.getByRole("button", { name: "Save reply" })).toBeEnabled();
  });

  it("requires explicit discard before closing a conversation with an unsaved reply", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<CareCommunication patientId="patient-priya" showReadState />);
    const input = openReply();
    fireEvent.change(input, { target: { value: "An unfinished reply" } });
    fireEvent.click(screen.getByRole("button", { name: "Close thread" }));
    expect(hook.closeCareCommunication).not.toHaveBeenCalled();
    expect(input).toHaveValue("An unfinished reply");
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Close thread" }));
    await waitFor(() => expect(hook.closeCareCommunication).toHaveBeenCalledExactlyOnceWith("family-thread"));
    expect(input).toHaveValue("");
    confirm.mockRestore();
  });

  it("explains the family audience and in-app delivery before saving a new message", async () => {
    render(<CareCommunication patientId="patient-priya" showReadState />);
    fireEvent.click(screen.getByRole("button", { name: "New message" }));
    const dialog = screen.getByRole("dialog", { name: "New message" });
    expect(within(dialog).getByText(/Your family and any connected care team can read this message/)).toBeVisible();
    fireEvent.change(within(dialog).getByLabelText("Subject"), { target: { value: "Family question" } });
    fireEvent.change(within(dialog).getByLabelText("Message", { exact: true }), { target: { value: "A message inside this care record" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save message" }));
    await screen.findByText("Message saved to this care conversation.");
    expect(hook.createCareCommunication).toHaveBeenCalledExactlyOnceWith("patient-priya", "information_request", "Family question", "A message inside this care record");
  });
});
