import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { CareCommunication, ResourceLibrary } from "../src/app/FamilyClinicianPanels";
import { PatientWorkspace } from "../src/app/PatientWorkspace";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  hook = {
    state, user: state.users.find((item) => item.role === "clinician"),
    store: { patientForUser: (_: unknown, id: string) => state.patients.find((item) => item.id === id) },
    createCareCommunication: vi.fn().mockResolvedValue("synthetic-message"),
  };
});

function fillMessage() {
  fireEvent.click(screen.getByRole("button", { name: "New message" }));
  const dialog = screen.getByRole("dialog", { name: "New message" });
  fireEvent.change(within(dialog).getByLabelText("Subject"), { target: { value: "Synthetic question" } });
  fireEvent.change(within(dialog).getByLabelText("Message", { exact: true }), { target: { value: "A synthetic message for interface verification." } });
  return dialog;
}

describe("Sharing actions and navigation", () => {
  it("protects a new message when closing and returns focus to its entry action", async () => {
    render(<CareCommunication patientId="patient-priya" />);
    const dialog = fillMessage();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(within(dialog).getByLabelText("Subject")).toHaveValue("Synthetic question");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close new message" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "New message" })).toHaveFocus();
  });

  it("records the selected message once while a save is pending", async () => {
    let finish!: (id: string) => void;
    hook.createCareCommunication.mockReturnValue(new Promise<string>((resolve) => { finish = resolve; }));
    render(<CareCommunication patientId="patient-priya" />);
    const dialog = fillMessage();
    const form = within(dialog).getByLabelText("Subject").closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(hook.createCareCommunication).toHaveBeenCalledExactlyOnceWith("patient-priya", "information_request", "Synthetic question", "A synthetic message for interface verification.");
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByRole("button", { name: "Recording..." })).toBeDisabled();
    await act(async () => { finish("synthetic-message"); });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("In-app care communication recorded and audited.").closest('[role="status"]')).toBeVisible();
  });

  it("keeps the message and its error together when recording fails", async () => {
    hook.createCareCommunication.mockRejectedValue(new Error("Synthetic recording failure"));
    render(<CareCommunication patientId="patient-priya" />);
    const dialog = fillMessage();
    fireEvent.click(within(dialog).getByRole("button", { name: "Record message" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Synthetic recording failure");
    expect(within(dialog).getByLabelText("Subject")).toHaveValue("Synthetic question");
    expect(within(dialog).getByLabelText("Message", { exact: true })).toHaveValue("A synthetic message for interface verification.");
    expect(within(dialog).getByRole("button", { name: "Record message" })).toBeEnabled();
  });

  it("distinguishes an empty resource library from resources awaiting family sharing", () => {
    const view = render(<ResourceLibrary patientId="patient-priya" />);
    expect(screen.getByRole("heading", { name: "No resources available" })).toBeVisible();
    hook.user = hook.state.users.find((item: any) => item.role === "family");
    view.rerender(<ResourceLibrary patientId="patient-priya" />);
    expect(screen.getByRole("heading", { name: "No resources shared yet" })).toBeVisible();
  });

  it("gives family Sharing a visible title and one return to the child's story", () => {
    hook.user = hook.state.users.find((item: any) => item.role === "family");
    const navigate = vi.fn();
    render(<PatientWorkspace patientId="patient-priya" onBack={vi.fn()} location={{ panel: "sharing", careSection: "records", reviewOpen: false }} onLocationChange={navigate} />);
    expect(screen.getByRole("heading", { level: 1, name: "Sharing and care team" })).toBeVisible();
    const returns = screen.getAllByRole("button", { name: /Back.*story/ });
    expect(returns).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
    fireEvent.click(returns[0]);
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ panel: "story" }));
  });
});
