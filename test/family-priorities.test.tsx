import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState, GoalProgress, PersonalisedGoal } from "../src/domain/model";
import { familyPriorities } from "../src/domain/family-priorities";
import { FamilyPrioritiesView } from "../src/app/FamilyPrioritiesView";

let hook: any;
const patientId = "patient-priya";
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

function goal(id = "morning", changes: Partial<PersonalisedGoal> = {}): PersonalisedGoal {
  return { id, patientId, title: "Morning routine", description: "Leave time for breakfast together.", ownerType: "family_defined", measurementType: "numeric", unit: "mornings", targetDate: null, status: "active", sourceKind: "family_entry", sourceRecordKey: id, ...changes };
}

function update(id: string, changes: Partial<GoalProgress> = {}): GoalProgress {
  return { id, patientId, goalId: "morning", observedOn: "2026-12-01", value: { kind: "numeric", value: 3 }, note: "Breakfast felt less rushed.", sourceKind: "family_entry", sourceRecordKey: id, ...changes };
}

beforeEach(() => {
  window.history.replaceState(null, "", "/#/home");
  const state = structuredClone(initialDemoState);
  state.personalisedGoals = [goal()];
  state.goalProgress = [update("first-update")];
  state.goalStatusEvents = [];
  hook = { state, user: state.users.find((item) => item.role === "family"),
    createPersonalisedGoal: vi.fn().mockImplementation(async (input) => { state.personalisedGoals.push(goal("new-goal", input)); }),
    recordGoalProgress: vi.fn().mockImplementation(async (input) => { state.goalProgress.push(update("new-update", input)); }),
    transitionGoalStatus: vi.fn().mockImplementation(async (goalId, toStatus, reason) => { state.goalStatusEvents!.push({ id: "new-status", goalId, patientId, toStatus, reason, fromStatus: "active", actorId: "family", createdAt: "2026-12-04T01:00:00Z" }); }),
  };
});

function view(callbacks: { onOpenStory?: () => void; onOpenReviews?: () => void; onOpenSharing?: () => void } = {}) {
  return render(<FamilyPrioritiesView patientId={patientId} onOpenStory={callbacks.onOpenStory ?? vi.fn()} onOpenReviews={callbacks.onOpenReviews ?? vi.fn()} onOpenSharing={callbacks.onOpenSharing ?? vi.fn()} />);
}

function goalRow() {
  const row = screen.getByRole("article", { name: "Morning routine" });
  return row;
}

describe("Family priority record boundaries", () => {
  it("scopes goals, updates and status events to the selected child before presenting priorities", () => {
    const state = hook.state as DemoState;
    state.personalisedGoals.push(goal("another-goal", { patientId: "other-child", title: "Other family goal" }));
    state.goalProgress.push(update("other-update", { patientId: "other-child", observedOn: "2099-01-01", value: { kind: "numeric", value: 999 } }));
    state.goalStatusEvents = [{ id: "other-status", patientId: "other-child", goalId: "morning", fromStatus: "active", toStatus: "closed", reason: "Other child's event", actorId: "other", createdAt: "2099-01-01T00:00:00Z" }];
    const picture = familyPriorities(state, patientId);
    expect(picture.goals.map((item) => item.goal.id)).toEqual(["morning"]);
    expect(picture.current).toHaveLength(1);
    expect(picture.goals[0].updates.map((item) => item.id)).toEqual(["first-update"]);
    expect(picture.goals[0].progress?.primary).toBe("3 mornings");
    expect(picture.updatedAt).toBe("2026-12-01");
    view();
    expect(screen.queryByText("Other family goal")).not.toBeInTheDocument();
    expect(screen.queryByText(/999/)).not.toBeInTheDocument();
  });

  it("shows only effectively active goals while retaining paused, achieved and closed records", () => {
    hook.state.goalStatusEvents.push({ id: "pause", patientId, goalId: "morning", fromStatus: "active", toStatus: "paused", reason: "Paused", actorId: "family", createdAt: "2026-12-03T00:00:00Z" });
    hook.state.personalisedGoals.push(
      goal("active", { title: "School bag" }),
      goal("paused", { title: "Paused goal", status: "paused" }),
      goal("achieved", { title: "Completed goal", status: "achieved" }),
      goal("closed", { title: "Closed goal", status: "closed" }),
    );
    const picture = familyPriorities(hook.state, patientId);
    expect(picture.current.map((item) => item.goal.id)).toEqual(["active"]);
    expect(picture.goals.map((item) => [item.goal.id, item.status])).toEqual([
      ["active", "active"], ["morning", "paused"], ["paused", "paused"], ["achieved", "achieved"], ["closed", "closed"],
    ]);
    view();
    expect(screen.getByRole("article", { name: "School bag" })).toBeVisible();
    for (const name of ["Morning routine", "Paused goal", "Completed goal", "Closed goal"]) {
      expect(screen.queryByRole("article", { name })).not.toBeInTheDocument();
    }
    expect(hook.state.personalisedGoals).toHaveLength(5);
    expect(picture.goals.find((item) => item.goal.id === "morning")?.updates[0].note).toBe("Breakfast felt less rushed.");
    expect(screen.queryByText(/clinical weighting|developmental risk|35%/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/paused and earlier goals stay available|Now · Paused · Earlier|What to focus on, and what to revisit/i)).not.toBeInTheDocument();
  });

  it("labels active goals with updates In progress and active goals without updates New", () => {
    hook.state.personalisedGoals.push(goal("new", { title: "School bag" }));
    hook.state.goalProgress.push(update("other-child-update", { patientId: "other-child", goalId: "new" }));
    view();
    expect(within(screen.getByRole("article", { name: "Morning routine" })).getByText("In progress", { selector: ".sr-only" })).toBeInTheDocument();
    expect(within(screen.getByRole("article", { name: "School bag" })).getByText("New", { selector: ".sr-only" })).toBeInTheDocument();
  });

  it("shows a resumed goal with its existing history when its latest recorded status becomes active", () => {
    hook.state.goalStatusEvents.push({ id: "pause", patientId, goalId: "morning", fromStatus: "active", toStatus: "paused", reason: "Paused", actorId: "family", createdAt: "2026-12-03T00:00:00Z" });
    const rendered = view();
    expect(screen.queryByRole("article", { name: "Morning routine" })).not.toBeInTheDocument();
    hook.state.goalStatusEvents.push({ id: "resume", patientId, goalId: "morning", fromStatus: "paused", toStatus: "active", reason: "Resumed", actorId: "family", createdAt: "2026-12-04T00:00:00Z" });
    rendered.rerender(<FamilyPrioritiesView patientId={patientId} onOpenStory={vi.fn()} onOpenReviews={vi.fn()} onOpenSharing={vi.fn()} />);
    const row = goalRow();
    expect(within(row).getByText("In progress", { selector: ".sr-only" })).toBeInTheDocument();
    fireEvent.click(within(row).getByRole("button", { name: "View updates" }));
    expect(within(screen.getByRole("dialog", { name: "Updates for Morning routine" })).getByText("Breakfast felt less rushed.")).toBeVisible();
  });

  it("keeps the goal row concise and opens its tracking details and dated history in a modal", () => {
    hook.state.goalProgress.push(update("earlier", { observedOn: "2026-11-29", value: { kind: "numeric", value: 1 }, note: "The first morning." }));
    view();
    const row = goalRow();
    expect(within(row).getByText("Latest update").nextElementSibling).toHaveTextContent(/^3 mornings$/);
    expect(within(row).queryByText("How we keep track")).not.toBeInTheDocument();
    expect(within(row).queryByText("Target date")).not.toBeInTheDocument();
    expect(within(row).queryByText("Status", { exact: true })).not.toBeInTheDocument();
    expect(within(row).queryByText("Breakfast felt less rushed.")).not.toBeInTheDocument();
    expect(row.querySelector("time")).toBeNull();
    expect(within(row).getAllByRole("button").map((button) => button.textContent)).toEqual(["View updates", "Update goal"]);
    const trigger = within(row).getByRole("button", { name: "View updates" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Updates for Morning routine" });
    expect(within(dialog).getByRole("heading", { name: "Updates for Morning routine" })).toHaveFocus();
    expect(within(dialog).getByText("How we keep track").nextElementSibling).toHaveTextContent("A number (mornings)");
    expect(within(dialog).getByText("Target date").nextElementSibling).toHaveTextContent("No date set");
    expect(within(dialog).getByText("Status").nextElementSibling).toHaveTextContent("In progress");
    const history = within(dialog).getByRole("list", { name: "Updates for Morning routine" });
    expect(within(history).getByText("Breakfast felt less rushed.")).toBeVisible();
    expect(within(history).getByText("The first morning.")).toBeVisible();
    expect(within(history).getAllByText("Source: Family")).toHaveLength(2);
    expect(Array.from(history.querySelectorAll("time")).map((time) => time.dateTime)).toEqual(["2026-12-01", "2026-11-29"]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("shows the recorded mornings value in the latest summary without replacing it with the update age", () => {
    hook.state.goalProgress = [update("two-mornings", { observedOn: "2020-01-01", value: { kind: "numeric", value: 2 } })];
    view();
    expect(within(goalRow()).getByText("Latest update").nextElementSibling).toHaveTextContent(/^2 mornings$/);
  });

  it("opens empty update history without manufacturing progress and returns focus on Escape", () => {
    hook.state.goalProgress = [];
    view();
    const row = goalRow();
    expect(within(row).getByText("No updates recorded yet")).toBeVisible();
    const trigger = within(row).getByRole("button", { name: "View updates" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Updates for Morning routine" });
    expect(within(dialog).getByText("Add a dated update when there is something to record.")).toBeVisible();
    expect(within(dialog).queryByRole("list", { name: "Updates for Morning routine" })).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(hook.state.goalProgress).toHaveLength(0);
  });
});

describe("Family priority editing", () => {
  it("opens the banner goal action directly into the protected form and saves a selected-child goal", async () => {
    view();
    const banner = screen.getByRole("region", { name: "How we prioritise" });
    fireEvent.click(within(banner).getByRole("button", { name: /Set a goal/ }));
    const dialog = screen.getByRole("dialog", { name: "Set a goal" });
    fireEvent.change(within(dialog).getByLabelText(/^Goal/), { target: { value: "Pack the school bag" } });
    fireEvent.change(within(dialog).getByLabelText("What would make a difference?"), { target: { value: "Have everything ready before breakfast." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save goal" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Your goal has been added.");
    expect(hook.createPersonalisedGoal).toHaveBeenCalledExactlyOnceWith({ patientId, title: "Pack the school bag", description: "Have everything ready before breakfast.", measurementType: "qualitative", unit: "", targetDate: null });
    expect(screen.getByRole("article", { name: "Pack the school bag" })).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("saves a numeric goal update with its note and original observation date", async () => {
    view();
    const row = screen.getByRole("article", { name: "Morning routine" });
    expect(screen.queryByRole("list", { name: "Updates for Morning routine" })).not.toBeInTheDocument();
    fireEvent.click(within(row).getByRole("button", { name: "Update goal" }));
    const dialog = screen.getByRole("dialog", { name: "Update Morning routine" });
    fireEvent.change(within(dialog).getByLabelText(/^Observation date/), { target: { value: "2026-12-03" } });
    fireEvent.change(within(dialog).getByLabelText(/^Value/), { target: { value: "5" } });
    fireEvent.change(within(dialog).getByLabelText("Note"), { target: { value: "Five calmer mornings." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save update" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Your goal update has been saved.");
    expect(hook.recordGoalProgress).toHaveBeenCalledExactlyOnceWith({ goalId: "morning", observedOn: "2026-12-03", value: { kind: "numeric", value: 5 }, note: "Five calmer mornings." });
    expect(within(row).getByText("Latest update").nextElementSibling).toHaveTextContent(/^5 mornings$/);
    fireEvent.click(within(row).getByRole("button", { name: "View updates" }));
    const historyDialog = screen.getByRole("dialog", { name: "Updates for Morning routine" });
    expect(within(historyDialog).getByText("Five calmer mornings.")).toBeVisible();
    expect(within(historyDialog).getByText("3 Dec 2026")).toHaveAttribute("datetime", "2026-12-03");
  });

  it("retains a failed update and protects it when cancellation is requested", async () => {
    hook.recordGoalProgress.mockRejectedValueOnce(new Error("Synthetic unavailable service"));
    view();
    fireEvent.click(within(goalRow()).getByRole("button", { name: "Update goal" }));
    const dialog = screen.getByRole("dialog", { name: "Update Morning routine" });
    fireEvent.change(within(dialog).getByLabelText(/^Observation date/), { target: { value: "2026-12-03" } });
    fireEvent.change(within(dialog).getByLabelText(/^Value/), { target: { value: "4" } });
    fireEvent.change(within(dialog).getByLabelText("Note"), { target: { value: "Keep this family observation." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save update" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Your entry is still here");
    expect(within(dialog).getByLabelText(/^Value/)).toHaveValue(4);
    expect(within(dialog).getByLabelText("Note")).toHaveValue("Keep this family observation.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(within(dialog).getByLabelText(/^Observation date/)).toHaveValue("2026-12-03");
    expect(within(dialog).getByLabelText("Note")).toHaveValue("Keep this family observation.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save update" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Your goal update has been saved.");
    expect(hook.recordGoalProgress).toHaveBeenCalledTimes(2);
  });

  it("moves from update history into the status form and restores focus when cancelled", () => {
    view();
    const trigger = within(goalRow()).getByRole("button", { name: "View updates" });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Updates for Morning routine" })).getByRole("button", { name: "Change goal status" }));
    expect(screen.queryByRole("dialog", { name: "Updates for Morning routine" })).not.toBeInTheDocument();
    const statusDialog = screen.getByRole("dialog", { name: "Change goal status" });
    expect(within(statusDialog).getByLabelText(/^Change status/)).toHaveFocus();
    fireEvent.click(within(statusDialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(hook.transitionGoalStatus).not.toHaveBeenCalled();
  });

  it.each([
    ["paused", "Paused for now"],
    ["achieved", "Marked as achieved"],
    ["closed", "Stopped tracking"],
  ])("removes a goal from current priorities after %s while retaining its recorded history", async (status, reason) => {
    view();
    const row = goalRow();
    fireEvent.click(within(row).getByRole("button", { name: "View updates" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Updates for Morning routine" })).getByRole("button", { name: "Change goal status" }));
    const dialog = screen.getByRole("dialog", { name: "Change goal status" });
    fireEvent.change(within(dialog).getByLabelText(/^Change status/), { target: { value: status } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save status" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Your goal status has been updated.");
    expect(hook.transitionGoalStatus).toHaveBeenCalledExactlyOnceWith("morning", status, reason);
    expect(screen.queryByRole("article", { name: "Morning routine" })).not.toBeInTheDocument();
    const picture = familyPriorities(hook.state, patientId);
    expect(picture.current).toHaveLength(0);
    expect(picture.goals[0].status).toBe(status);
    expect(picture.goals[0].goal.title).toBe("Morning routine");
    expect(picture.goals[0].updates[0].note).toBe("Breakfast felt less rushed.");
  });
});

describe("Connected family story", () => {
  it("changes the supporting panel and routes its actions to the selected destination", () => {
    const onOpenStory = vi.fn(), onOpenReviews = vi.fn(), onOpenSharing = vi.fn();
    view({ onOpenStory, onOpenReviews, onOpenSharing });
    const options = within(screen.getByRole("group", { name: "Explore your connected story" }));
    const detail = within(screen.getByRole("region", { name: "Connected story detail" }));
    fireEvent.click(options.getByRole("button", { name: "Everyday updates" }));
    expect(options.getByRole("button", { name: "Everyday updates" })).toHaveAttribute("aria-pressed", "true");
    expect(detail.getByRole("heading", { name: "Small moments belong in the bigger picture." })).toBeVisible();
    fireEvent.click(detail.getByRole("button", { name: "Open your story" }));
    expect(onOpenStory).toHaveBeenCalledOnce();
    fireEvent.click(options.getByRole("button", { name: "Shared reviews" }));
    fireEvent.click(detail.getByRole("button", { name: "See progress reviews" }));
    expect(onOpenReviews).toHaveBeenCalledOnce();
    fireEvent.click(options.getByRole("button", { name: "Care team" }));
    fireEvent.click(detail.getByRole("button", { name: "Open messages" }));
    expect(onOpenSharing).toHaveBeenCalledOnce();
  });

  it("explains the empty state without manufacturing priorities or progress", () => {
    hook.state.personalisedGoals = [];
    hook.state.goalProgress = [];
    view();
    expect(screen.getByRole("heading", { name: "Start with something that matters to your family" })).toBeVisible();
    expect(screen.queryByText("Latest update")).not.toBeInTheDocument();
    expect(screen.queryByText(/clinical weighting|developmental risk|%/i)).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("region", { name: "What your family is working towards." })).getByRole("button", { name: "Set a goal" }));
    expect(screen.getByRole("dialog", { name: "Set a goal" })).toBeVisible();
  });
});


it("restores access to paused goals and their updates without adding them to current priorities", async () => {
  hook.state.goalStatusEvents.push({ id: "paused", patientId, goalId: "morning", fromStatus: "active", toStatus: "paused", reason: "Break", actorId: "family", createdAt: "2026-12-04T00:00:00Z" });
  view();
  fireEvent.click(screen.getByText("Paused and earlier goals (1)"));
  const trigger = await screen.findByRole("button", { name: "View goal and updates" });
  fireEvent.click(trigger);
  expect(screen.getByText("Breakfast felt less rushed.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Change goal status" }));
  const dialog = screen.getByRole("dialog", { name: "Change goal status" });
  fireEvent.change(within(dialog).getByLabelText(/^Change status/), { target: { value: "active" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save status" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Your goal status has been updated.");
  expect(familyPriorities(hook.state, patientId).current).toHaveLength(1);
});
