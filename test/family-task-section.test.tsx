import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { FamilyTaskSection } from "../src/app/FamilyTaskSection";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

function action(id: string, extra: Record<string, unknown> = {}) {
  return { id, patientId: "patient-priya", audience: "family", status: "open", title: `Task ${id}`, detail: "Keep your notes together.", dueDate: "2026-12-07", dueLabel: "Due 7 Dec 2026", ...extra };
}
function request(id: string, extra: Record<string, unknown> = {}) {
  return { id, patientId: "patient-priya", respondent: "parent", status: "issued", displayName: `Questionnaire ${id}`, instrumentKey: "swan", instrumentVersion: "1.0", dueDate: "2026-12-11", dueLabel: "Due 11 Dec 2026", completedAt: null, ...extra };
}
beforeEach(() => {
  const state = structuredClone(initialDemoState);
  state.actions = []; state.measurementRequests = []; state.measurementSessions = [];
  hook = { state, user: state.users.find((item) => item.role === "family"), completeAction: vi.fn().mockResolvedValue(undefined), reopenFamilyTask: vi.fn().mockResolvedValue(undefined) };
});

describe("Family practical tasks", () => {
  it("shows every assigned family task and only the selected child's parent questionnaires", () => {
    hook.state.actions = [action("one"), action("two"), action("three"), action("four"), action("private", { audience: "clinician" }), action("other", { patientId: "other-child" })];
    hook.state.measurementRequests = [request("current"), request("teacher", { respondent: "teacher" }), request("other", { patientId: "other-child" }), request("cancelled", { status: "cancelled" })];
    render(<FamilyTaskSection patientId="patient-priya" onOpenQuestionnaire={vi.fn()} />);
    const tasks = within(screen.getByRole("list", { name: "Tasks to do" }));
    expect(tasks.getAllByRole("listitem")).toHaveLength(5);
    expect(tasks.getByRole("heading", { name: "Task four" })).toBeVisible();
    for (const text of ["Task private", "Task other", "Questionnaire teacher", "Questionnaire other", "Questionnaire cancelled"]) expect(screen.queryByText(text)).not.toBeInTheDocument();
  });

  it("routes an own saved questionnaire draft by its exact request and keeps completed questionnaires read-only", () => {
    hook.state.measurementRequests = [request("draft"), request("finished", { status: "completed", completedAt: "2026-12-01T12:00:00Z" })];
    hook.state.measurementSessions = [{ id: "saved", patientId: "patient-priya", requestId: "draft", contributorId: hook.user.id, status: "draft", responses: [{ itemKey: "item-1", state: "answered", rawValue: 1 }] }];
    const onOpenQuestionnaire = vi.fn();
    render(<FamilyTaskSection patientId="patient-priya" onOpenQuestionnaire={onOpenQuestionnaire} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue questionnaire: Questionnaire draft" }));
    expect(onOpenQuestionnaire).toHaveBeenCalledExactlyOnceWith("draft");
    fireEvent.click(screen.getByText("Completed tasks (1)"));
    const completed = within(screen.getByRole("article", { name: "Questionnaire finished" }));
    expect(completed.getByText(/Completed/)).toBeVisible();
    expect(completed.queryByRole("button")).not.toBeInTheDocument();
    expect(hook.completeAction).not.toHaveBeenCalled();
  });

  it("waits for one acknowledged completion, then reflects completed source history and permits reopening", async () => {
    hook.state.actions = [action("one")];
    let acknowledge!: () => void;
    hook.completeAction.mockImplementation(() => new Promise<void>((resolve) => { acknowledge = resolve; }));
    const view = render(<FamilyTaskSection patientId="patient-priya" onOpenQuestionnaire={vi.fn()} />);
    const complete = screen.getByRole("button", { name: "Mark done: Task one" });
    fireEvent.click(complete); fireEvent.click(complete);
    expect(hook.completeAction).toHaveBeenCalledExactlyOnceWith("one");
    expect(complete).toBeDisabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    await act(async () => { acknowledge(); });
    expect(screen.getByRole("status")).toHaveTextContent("Task marked as done.");
    hook.state.actions = [action("one", { status: "complete", completedAt: "2026-12-04T00:00:00Z" })];
    view.rerender(<FamilyTaskSection patientId="patient-priya" onOpenQuestionnaire={vi.fn()} />);
    expect(screen.getByText("You are up to date")).toBeVisible();
    fireEvent.click(screen.getByText("Completed tasks (1)"));
    fireEvent.click(screen.getByRole("button", { name: "Mark as not done: Task one" }));
    await waitFor(() => expect(hook.reopenFamilyTask).toHaveBeenCalledExactlyOnceWith("one"));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Task moved back to your to-do list."));
  });

  it("retains a failed task and permits a retry without changing questionnaire or goal status", async () => {
    hook.state.actions = [action("one")];
    hook.state.measurementRequests = [request("open")];
    const goalsBefore = structuredClone(hook.state.personalisedGoals);
    hook.completeAction.mockRejectedValueOnce(new Error("The task could not be saved."));
    render(<FamilyTaskSection patientId="patient-priya" onOpenQuestionnaire={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark done: Task one" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The task could not be saved.");
    expect(screen.getByRole("heading", { name: "Task one" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Mark done: Task one" }));
    await waitFor(() => expect(hook.completeAction).toHaveBeenCalledTimes(2));
    expect(hook.state.measurementRequests[0].status).toBe("issued");
    expect(hook.state.personalisedGoals).toEqual(goalsBefore);
  });
  it("shows at most five due-ordered tasks at a time and keeps the remainder accessible", () => {
    hook.state.actions = Array.from({length: 8}, (_, i) => action(String(i), { dueDate: `2026-12-${String(i + 1).padStart(2, "0")}` }));
    const view=render(<FamilyTaskSection patientId="patient-priya" onOpenQuestionnaire={vi.fn()} />);
    const tasks=screen.getByRole("list", {name: "Tasks to do"});
    expect(within(tasks).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByText("1–5 of 8 tasks")).toBeVisible();
    expect(screen.queryByRole("heading", {name: "Task 5"})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name: "Next tasks"}));
    expect(within(tasks).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("heading", {name: "Task 5"})).toBeVisible();
    expect(screen.getByRole("button", {name: "Next tasks"})).toBeDisabled();
    hook.state.actions=hook.state.actions.slice(0,5);
    view.rerender(<FamilyTaskSection patientId="patient-priya" onOpenQuestionnaire={vi.fn()} />);
    expect(within(tasks).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.queryByRole("navigation", {name: "Task pages"})).not.toBeInTheDocument();
  });

});
