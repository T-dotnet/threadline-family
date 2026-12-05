import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyOverview, type FamilyOverviewProps } from "../src/app/FamilyOverview";
import { initialDemoState } from "../src/data/fixtures";
import type { PersonalisedGoal } from "../src/domain/model";

let hook: any;
const patientId = "patient-priya";
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

function goal(id: string, changes: Partial<PersonalisedGoal> = {}): PersonalisedGoal {
  return { id, patientId, title: id === "morning" ? "Morning routine" : "School bag", description: "A synthetic family goal.", ownerType: "family_defined", measurementType: "qualitative", unit: "", targetDate: null, status: "active", sourceKind: "family_entry", sourceRecordKey: id, ...changes };
}
function props(childId = patientId): FamilyOverviewProps {
  return { patientId: childId, onAddNote: vi.fn(), onOpenQuestionnaire: vi.fn(), onOpenQuestionnaires: vi.fn(), onOpenUnderstanding: vi.fn(), onOpenSummary: vi.fn(), onOpenReviews: vi.fn(), onOpenMessages: vi.fn(), onOpenPriorities: vi.fn() };
}
beforeEach(() => {
  window.history.replaceState(null, "", `/#/family/${patientId}/overview`);
  const state = structuredClone(initialDemoState);
  state.patients.push({ ...state.patients[0], id: "other-child", givenName: "Alex" });
  state.personalisedGoals = [goal("morning")];
  state.goalProgress = [];
  state.goalStatusEvents = [];
  hook = { state, user: { ...state.users.find(item => item.role === "family"), id: "home-family-one" }, recordGoalProgress: vi.fn().mockResolvedValue(undefined), createPersonalisedGoal: vi.fn().mockResolvedValue(undefined) };
});
function openGoals() {
  const trigger = within(screen.getByRole("article", { name: "Your goals" })).getByRole("button", { name: /^Update goals?$/ });
  trigger.focus(); fireEvent.click(trigger);
  return trigger;
}
function chooseGoal(title: string) {
  const picker = screen.getByRole("dialog", { name: "Update goals" });
  fireEvent.click(within(within(picker).getByRole("article", { name: title })).getByRole("button", { name: "Update goal" }));
  return screen.getByRole("dialog", { name: `Update ${title}` });
}

describe("Home goal dialog integration", () => {
  it("opens the only active goal directly, with a native footer submit associated to its form and no route change", () => {
    const callbacks = props(); render(<FamilyOverview {...callbacks} />);
    const address = window.location.hash;
    const trigger = openGoals();
    const dialog = screen.getByRole("dialog", { name: "Update Morning routine" });
    expect(within(dialog).queryByRole("button", { name: "All goals" })).not.toBeInTheDocument();
    const note = within(dialog).getByLabelText("What changed?");
    const submit = within(dialog).getByRole("button", { name: "Save update" });
    expect(submit.closest("[data-ui='modal-actions']")).not.toBeNull();
    expect((submit as HTMLButtonElement).form).toBe(note.closest("form"));
    expect(callbacks.onOpenPriorities).not.toHaveBeenCalled();
    expect(window.location.hash).toBe(address);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("opens goal creation for the selected child when no active goal remains", () => {
    hook.state.personalisedGoals = [goal("paused", { status: "paused" }), goal("other", { patientId: "other-child" })];
    const callbacks = props(); render(<FamilyOverview {...callbacks} />);
    const address = window.location.hash;
    fireEvent.click(within(screen.getByRole("article", { name: "Your goals" })).getByRole("button", { name: "Set a goal" }));
    const dialog = screen.getByRole("dialog", { name: "Set a goal" });
    expect(within(dialog).getByLabelText("Goal")).toHaveValue("");
    expect(within(dialog).getByRole("button", { name: "Save goal" })).toBeEnabled();
    expect(callbacks.onOpenPriorities).not.toHaveBeenCalled();
    expect(window.location.hash).toBe(address);
  });

  it("offers only the selected child's effectively active goals and updates the chosen goal", async () => {
    hook.state.personalisedGoals = [goal("morning"), goal("bag"), goal("paused", { title: "Paused goal", status: "paused" }), goal("achieved", { title: "Achieved goal", status: "achieved" }), goal("closed", { title: "Closed goal", status: "closed" }), goal("event-paused", { title: "Paused by update" }), goal("other", { patientId: "other-child", title: "Alex's goal" })];
    hook.state.goalStatusEvents = [{ id: "pause", patientId, goalId: "event-paused", toStatus: "paused", createdAt: "2026-12-04T00:00:00Z" }];
    render(<FamilyOverview {...props()} />); openGoals();
    const picker = screen.getByRole("dialog", { name: "Update goals" });
    expect(within(picker).getAllByRole("article")).toHaveLength(2);
    for (const title of ["Paused goal", "Achieved goal", "Closed goal", "Paused by update", "Alex's goal"]) expect(within(picker).queryByText(title)).not.toBeInTheDocument();
    const dialog = chooseGoal("School bag");
    fireEvent.change(within(dialog).getByLabelText("What changed?"), { target: { value: "The bag was ready before breakfast." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save update" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Your goal update has been saved.");
    expect(hook.recordGoalProgress).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ goalId: "bag", note: "The bag was ready before breakfast." }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("protects an editor when going back to the goal picker and retains text after Keep editing", () => {
    hook.state.personalisedGoals.push(goal("bag"));
    render(<FamilyOverview {...props()} />); openGoals();
    const dialog = chooseGoal("School bag");
    const note = within(dialog).getByLabelText("What changed?");
    fireEvent.change(note, { target: { value: "Keep this unsaved update" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "All goals" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
    expect(within(dialog).queryByRole("button", { name: "Save update" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(note).toHaveValue("Keep this unsaved update");
    fireEvent.click(within(dialog).getByRole("button", { name: "All goals" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    expect(screen.getByRole("dialog", { name: "Update goals" })).toBeVisible();
    expect(hook.recordGoalProgress).not.toHaveBeenCalled();
  });

  it("keeps a failed update in its selected-goal editor with an enabled retry", async () => {
    hook.recordGoalProgress.mockRejectedValueOnce(new Error("Synthetic storage unavailable"));
    render(<FamilyOverview {...props()} />); openGoals();
    const dialog = screen.getByRole("dialog", { name: "Update Morning routine" });
    fireEvent.change(within(dialog).getByLabelText("What changed?"), { target: { value: "Retain this dated observation" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save update" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Your entry is still here");
    expect(within(dialog).getByLabelText("What changed?")).toHaveValue("Retain this dated observation");
    expect(within(dialog).getByRole("button", { name: "Save update" })).toBeEnabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeEnabled();
  });

  it("locks Back, Cancel, close and repeat submission while the selected goal save is pending", async () => {
    hook.state.personalisedGoals.push(goal("bag"));
    let finish!: () => void;
    hook.recordGoalProgress.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    render(<FamilyOverview {...props()} />); openGoals();
    const dialog = chooseGoal("School bag");
    fireEvent.change(within(dialog).getByLabelText("What changed?"), { target: { value: "A pending update" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save update" }));
    expect(dialog).toHaveAttribute("aria-busy", "true");
    for (const name of ["All goals", "Cancel", "Close dialog", "Saving..."]) expect(within(dialog).getByRole("button", { name })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dialog).toBeVisible();
    expect(hook.recordGoalProgress).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("clears an editor when child or account changes and does not reopen it when that scope returns", () => {
    hook.state.personalisedGoals.push(goal("other", { patientId: "other-child", title: "Alex's goal" }));
    const view = render(<FamilyOverview {...props()} />); openGoals();
    fireEvent.change(screen.getByLabelText("What changed?"), { target: { value: "Priya-only unsaved update" } });
    view.rerender(<FamilyOverview {...props("other-child")} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    view.rerender(<FamilyOverview {...props()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    openGoals();
    expect(screen.getByRole("dialog", { name: "Update Morning routine" })).toBeVisible();
    expect(screen.getByLabelText("What changed?")).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    view.rerender(<FamilyOverview {...props("other-child")} />);
    openGoals();
    expect(screen.getByRole("dialog", { name: "Update Alex's goal" })).toBeVisible();
    expect(screen.getByLabelText("What changed?")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("What changed?"), { target: { value: "First account's unsaved update" } });
    hook.user = { ...hook.user, id: "home-family-two" };
    view.rerender(<FamilyOverview {...props("other-child")} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    hook.user = { ...hook.user, id: "home-family-one" };
    view.rerender(<FamilyOverview {...props("other-child")} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    openGoals();
    expect(screen.getByLabelText("What changed?")).toHaveValue("");
    expect(hook.recordGoalProgress).not.toHaveBeenCalled();
  });
});
