import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { ThreadlineFamilyHome } from "../src/app/ThreadlineFamilyHome";
import { FamilyObservationForm } from "../src/app/StoryRecord";
import { MeasurementPanel } from "../src/app/MeasurementPanel";
import { homeLocation, locationHref, readLocation } from "../src/app/app-navigation";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  hook = {
    state, user: state.users.find((item) => item.role === "family"),
    store: { accessiblePatients: () => state.patients },
    recordObservation: vi.fn().mockResolvedValue(undefined),
    recordStrength: vi.fn().mockResolvedValue(undefined),
    markCareCommunicationRead: vi.fn().mockResolvedValue(undefined),
  };
});

describe("Family home task identity", () => {
  it("shows every parent task and opens the selected request rather than an unrelated questionnaire", () => {
    const first = hook.state.measurementRequests[0];
    hook.state.measurementRequests.push({ ...first, id: "second-parent-request", displayName: "Second synthetic questionnaire" });
    const open = vi.fn();
    render(<ThreadlineFamilyHome onOpenPatient={vi.fn()} onOpenQuestionnaire={open} />);
    const tasks = screen.getByRole("list", { name: "Your tasks" });
    expect(within(tasks).getByRole("heading", { name: first.displayName })).toBeVisible();
    expect(within(tasks).getByRole("heading", { name: "Second synthetic questionnaire" })).toBeVisible();
    expect(within(tasks).queryByText("Teacher")).not.toBeInTheDocument();
    fireEvent.click(within(tasks).getByRole("button", { name: "Open Second synthetic questionnaire" }));
    expect(open).toHaveBeenCalledExactlyOnceWith(first.patientId, "second-parent-request");
  });

  it("reserves Continue for the signed-in parent's own draft", () => {
    const request = hook.state.measurementRequests[0];
    hook.state.measurementSessions = [{ id: "someone-elses-draft", patientId: request.patientId, requestId: request.id, contributorId: "another-family-member", status: "in_progress" }];
    const open = vi.fn();
    const view = render(<ThreadlineFamilyHome onOpenPatient={vi.fn()} onOpenQuestionnaire={open} />);
    expect(screen.queryByRole("button", { name: `Continue ${request.displayName}` })).not.toBeInTheDocument();
    hook.state.measurementSessions[0].contributorId = hook.user.id;
    view.rerender(<ThreadlineFamilyHome onOpenPatient={vi.fn()} onOpenQuestionnaire={open} />);
    expect(screen.queryByRole("button", { name: `Continue ${request.displayName}` })).not.toBeInTheDocument();
    hook.state.measurementSessions[0].responses = [{ itemKey: "first", state: "answered", rawValue: 0 }];
    view.rerender(<ThreadlineFamilyHome onOpenPatient={vi.fn()} onOpenQuestionnaire={open} />);
    fireEvent.click(screen.getByRole("button", { name: `Continue ${request.displayName}` }));
    expect(open).toHaveBeenCalledExactlyOnceWith(request.patientId, request.id);
  });

  it("round trips encoded request identity without adding it to clinician or story routes", () => {
    const location = { ...homeLocation, patientId: "child-1", family: true, panel: "evidence" as const, requestId: "scheduled/request & 2" };
    const href = locationHref(location);
    expect(href).toContain("?request=scheduled%2Frequest%20%26%202");
    expect(readLocation(href)).toMatchObject(location);
    expect(locationHref({ ...location, panel: "story" })).not.toContain("request=");
    expect(readLocation("#/clients/child-1/evidence?request=other").requestId).toBeUndefined();
  });

  it("shows only the selected parent request and handles other-child and teacher requests as unavailable", () => {
    const first = hook.state.measurementRequests[0];
    hook.state.measurementRequests.push({ ...first, id: "another-request", displayName: "Another synthetic questionnaire" });
    const view = render(<MeasurementPanel patientId={first.patientId} requestId={first.id} sections="requests" />);
    expect(screen.getByRole("heading", { name: first.displayName })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Another synthetic questionnaire" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Browse questionnaires" })).not.toBeInTheDocument();
    view.rerender(<MeasurementPanel patientId={first.patientId} requestId="request-priya-teacher-swan" sections="requests" />);
    expect(screen.getByRole("heading", { name: "This questionnaire is unavailable" })).toBeVisible();
    view.rerender(<MeasurementPanel patientId="another-child" requestId={first.id} sections="requests" />);
    expect(screen.getByRole("heading", { name: "This questionnaire is unavailable" })).toBeVisible();
  });

  it("resets the note composer when switching children and opens sharing for the selected child", () => {
    const first = hook.state.patients[0];
    hook.state.patients.push({ ...first, id: "second-child", givenName: "Alex" });
    const navigate = vi.fn();
    render(<ThreadlineFamilyHome onOpenPatient={vi.fn()} location={{ ...homeLocation }} onLocationChange={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    fireEvent.change(screen.getByLabelText("What did you notice?"), { target: { value: "First child's unsaved note" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Child" }), { target: { value: "second-child" } });
    expect(screen.queryByLabelText("What did you notice?")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Help and safety"));
    fireEvent.click(screen.getByRole("button", { name: "Sharing and connections" }));
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ patientId: "second-child", panel: "sharing", sharingSection: "permissions" }));
  });

  it("supports keyboard navigation between family views without discarding an open note", () => {
    render(<ThreadlineFamilyHome onOpenPatient={vi.fn()} />);
    const overview = screen.getByRole("tab", { name: "Overview" });
    expect(overview).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    fireEvent.change(screen.getByLabelText("What did you notice?"), { target: { value: "Keep this note while checking Help" } });
    fireEvent.keyDown(overview, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Story" })).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Current chapter" })).toBeVisible();
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("Keep this note while checking Help");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Story" }), { key: "Home" });
    expect(overview).toHaveFocus();
    expect(screen.getByRole("list", { name: "Your tasks" })).toBeVisible();
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("Keep this note while checking Help");
  });

  it("keeps messages available inside Sharing when the selected child has no messages", () => {
    hook.state.careCommunicationThreads = [];
    render(<ThreadlineFamilyHome onOpenPatient={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Sharing" }));
    expect(screen.getByRole("heading", { name: "No messages yet" })).toBeVisible();
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "family-sections-sharing");
  });
});

describe("Family note saving", () => {
  it("retains text, date and type after failure and retries the same strength successfully", async () => {
    hook.recordStrength.mockRejectedValueOnce(new Error("Synthetic write failed"));
    render(<FamilyObservationForm patientId="patient-priya" childName="Priya" embedded />);
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    fireEvent.change(screen.getByLabelText("What did you notice?"), { target: { value: "A synthetic note to preserve" } });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "strength" } });
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to Priya's Thread" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your text is still here");
    expect(screen.getByLabelText("What did you notice?")).toHaveValue("A synthetic note to preserve");
    expect(screen.getByLabelText("Type")).toHaveValue("strength");
    expect(screen.getByLabelText("Date")).toHaveValue("2026-12-01");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add to Priya's Thread" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Added to Priya's Thread.");
    expect(hook.recordStrength).toHaveBeenLastCalledWith({ patientId: "patient-priya", category: "strength", reflection: "A synthetic note to preserve", observedOn: "2026-12-01", informant: "parent" });
    expect(hook.recordObservation).not.toHaveBeenCalled();
  });

  it("locks saving and cancellation while the note is pending and prevents duplicate submissions", async () => {
    let finish!: () => void;
    hook.recordObservation.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    render(<FamilyObservationForm patientId="patient-priya" childName="Priya" embedded />);
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    const input = screen.getByLabelText("What did you notice?");
    fireEvent.change(input, { target: { value: "One synthetic update" } });
    const form = input.closest("form")!;
    fireEvent.submit(form); fireEvent.submit(form);
    expect(hook.recordObservation).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Adding note..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(input).toBeDisabled();
    await act(async () => finish());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Added to Priya's Thread."));
  });
});
