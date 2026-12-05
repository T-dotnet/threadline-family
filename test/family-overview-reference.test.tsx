import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { FamilyOverview } from "../src/app/FamilyOverview";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  hook = { state, user: state.users.find((item) => item.role === "family"), completeAction: vi.fn().mockResolvedValue(undefined) };
});

function overview() {
  const onAddNote = vi.fn(), onOpenSummary = vi.fn(), onOpenUnderstanding = vi.fn(), onOpenQuestionnaire = vi.fn(), onOpenQuestionnaires = vi.fn(), onOpenReviews = vi.fn(), onOpenPriorities = vi.fn();
  render(<FamilyOverview patientId="patient-priya" onAddNote={onAddNote} onOpenQuestionnaire={onOpenQuestionnaire} onOpenQuestionnaires={onOpenQuestionnaires} onOpenUnderstanding={onOpenUnderstanding} onOpenSummary={onOpenSummary} onOpenReviews={onOpenReviews} onOpenMessages={vi.fn()} onOpenPriorities={onOpenPriorities} />);
  return { onAddNote, onOpenPriorities, onOpenReviews, onOpenSummary, onOpenUnderstanding, onOpenQuestionnaire, onOpenQuestionnaires };
}

describe("Home reference composition", () => {
  it("keeps synthesis, review and Now/Next/Later above the goals-only section", () => {
    hook.state.patients.find((item: any) => item.id === "patient-priya").nextReviewDate = "2026-12-10";
    hook.state.patients.push({ ...hook.state.patients[0], id: "other-child", givenName: "Alex", nextReviewDate: "2026-12-25" });
    const request = hook.state.measurementRequests[0];
    hook.state.measurementRequests = [1, 2, 3].map((value) => ({ ...request, id: `request-${value}`, displayName: `Questionnaire ${value}`, dueDate: `2026-12-${10 + value}` }));
    hook.state.actions = [];
    const callbacks = overview();
    const synthesis = screen.getByRole("region", { name: "Key synthesis" });
    const review = screen.getByRole("complementary", { name: "Next review" });
    const toDo = screen.getByRole("region", { name: "To do" });
    expect(screen.queryByRole("region", { name: "Your goals" })).not.toBeInTheDocument();
    const ready = screen.getByRole("heading", { name: "Ready when you are.", level: 2 });
    expect(screen.queryByRole("article", { name: "Your questionnaires" })).not.toBeInTheDocument();
    const goals = screen.getByRole("article", { name: "Your goals" });
    expect(screen.queryByRole("region", { name: "Practical things to do." })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Tasks to do" })).not.toBeInTheDocument();
    expect(within(review).getByText("10 Dec 2026")).toHaveAttribute("datetime", "2026-12-10");
    expect(within(review).queryByText("25 Dec 2026")).not.toBeInTheDocument();
    for (const [index, label] of ["Now", "Next", "Later"].entries()) {
      const group = within(toDo).getByRole("region", { name: label });
      expect(within(group).getByRole("heading", { name: label, level: 3 })).toBeVisible();
      expect(within(group).getByRole("heading", { name: `Questionnaire ${index + 1}`, level: 4 })).toBeVisible();
    }
    const originalAndNew = [synthesis, toDo, ready];
    for (let index = 1; index < originalAndNew.length; index++) expect(originalAndNew[index - 1].compareDocumentPosition(originalAndNew[index]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("Latest shared summary")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Family care summary" })).not.toBeInTheDocument();
    expect(ready.compareDocumentPosition(goals) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(ready.closest("section")!).getAllByRole("article")).toHaveLength(1);
    fireEvent.click(within(review).getByRole("button", { name: "View reviews" }));
    expect(callbacks.onOpenReviews).toHaveBeenCalledOnce();
    fireEvent.click(within(toDo).getByRole("button", { name: "Open Questionnaire 2" }));
    expect(callbacks.onOpenQuestionnaire).toHaveBeenCalledWith("request-2");
    fireEvent.click(within(toDo).getByRole("button", { name: "All questionnaires" }));
    expect(callbacks.onOpenQuestionnaires).toHaveBeenCalledOnce();
  });

  it("opens the selected child's next parent questionnaire without exposing other requests", () => {
    const request = hook.state.measurementRequests[0];
    hook.state.measurementRequests = [
      { ...request, id: "later", displayName: "Later questionnaire", dueDate: "2026-12-15" },
      { ...request, id: "next", displayName: "Next questionnaire", dueDate: "2026-12-11" },
      { ...request, id: "teacher", displayName: "Teacher-only request", respondent: "teacher" },
      { ...request, id: "other", displayName: "Another child's request", patientId: "other-child" },
      { ...request, id: "cancelled", displayName: "Cancelled request", status: "cancelled" },
    ];
    const callbacks = overview();
    const toDo = within(screen.getByRole("region", { name: "To do" }));
    const now = within(toDo.getByRole("region", { name: "Now" }));
    expect(now.getByRole("heading", { name: "Next questionnaire" })).toBeVisible();
    expect(now.getByText("Due 11 Dec 2026")).toHaveAttribute("datetime", "2026-12-11");
    expect(within(toDo.getByRole("region", { name: "Next" })).getByRole("heading", { name: "Later questionnaire" })).toBeVisible();
    for (const text of ["Teacher-only request", "Another child's request", "Cancelled request"]) expect(toDo.queryByText(text)).not.toBeInTheDocument();
    fireEvent.click(now.getByRole("button", { name: "Open Next questionnaire" }));
    expect(callbacks.onOpenQuestionnaire).toHaveBeenCalledWith("next");
  });

  it("lets the family continue its own saved questionnaire ahead of a new request", () => {
    const request = hook.state.measurementRequests[0];
    hook.state.measurementRequests = [
      { ...request, id: "new", displayName: "New questionnaire", dueDate: "2026-12-05" },
      { ...request, id: "saved", displayName: "Saved questionnaire", dueDate: "2026-12-11" },
    ];
    hook.state.measurementSessions = [{ id: "draft", patientId: "patient-priya", requestId: "saved", contributorId: hook.user.id, status: "draft", responses: [{ itemKey: "draft-item", state: "answered", value: 1 }] }];
    const callbacks = overview();
    const now = within(screen.getByRole("region", { name: "Now" }));
    expect(now.getByRole("heading", { name: "Saved questionnaire", level: 4 })).toBeVisible();
    expect(now.getByText("Pick up from your saved answers.")).toBeVisible();
    fireEvent.click(now.getByRole("button", { name: "Continue Saved questionnaire" }));
    expect(callbacks.onOpenQuestionnaire).toHaveBeenCalledWith("saved");
  });

  it("restores the original task synthesis and links only when a current family summary is shared", () => {
    const base = { patientId: "patient-priya", audience: "family", status: "approved", sharingStatus: "shared", revokedAt: null, createdAt: "2026-12-01T00:00:00Z", sharedAt: "2026-12-01T00:00:00Z" };
    hook.state.reviewReports = [
      { ...base, id: "old", content: { familyNarrative: "Old shared narrative" } },
      { ...base, id: "current", supersedesId: "old", content: { familyNarrative: "Current shared family narrative" } },
      { ...base, id: "draft", status: "draft", content: { familyNarrative: "Private draft narrative" } },
      { ...base, id: "withheld", sharingStatus: "withheld", content: { familyNarrative: "Private withheld narrative" } },
      { ...base, id: "revoked", revokedAt: "2026-12-03T00:00:00Z", content: { familyNarrative: "Revoked narrative" } },
      { ...base, id: "clinician", audience: "clinician", content: { familyNarrative: "Clinician-only narrative" } },
      { ...base, id: "other", patientId: "another-child", content: { familyNarrative: "Another family's narrative" } },
    ];
    const callbacks = overview();
    const synthesis = within(screen.getByRole("region", { name: "Key synthesis" }));
    expect(synthesis.getByText(/You have.*things? to do for Priya|There are no questionnaires or tasks to complete for Priya/)).toBeVisible();
    for (const text of ["Current shared family narrative", "Old shared narrative", "Private draft narrative", "Private withheld narrative", "Revoked narrative", "Clinician-only narrative", "Another family's narrative"]) expect(screen.queryByText(new RegExp(text))).not.toBeInTheDocument();
    expect(screen.queryByText("Latest shared summary")).not.toBeInTheDocument();
    fireEvent.click(synthesis.getByRole("button", { name: "Read shared summary" }));
    expect(callbacks.onOpenSummary).toHaveBeenCalledOnce();
    expect(screen.queryByRole("navigation", { name: "More from your family workspace" })).not.toBeInTheDocument();
    const notePrompt = within(screen.getByRole("region", { name: "Everyday updates" }));
    expect(notePrompt.getAllByRole("button")).toHaveLength(1);
    expect(notePrompt.queryByRole("button", { name: "Open story" })).not.toBeInTheDocument();
    fireEvent.click(notePrompt.getByRole("button", { name: "Add a note" }));
    expect(callbacks.onAddNote).toHaveBeenCalledOnce();
    expect(callbacks.onOpenUnderstanding).not.toHaveBeenCalled();
  });

  it("shows honest empty care context and opens goal creation while keeping Home in place", () => {
    hook.state.reviewReports = []; hook.state.measurementRequests = []; hook.state.actions = []; hook.state.personalisedGoals = [];
    hook.state.patients.find((item: any) => item.id === "patient-priya").nextReviewDate = null;
    const callbacks = overview();
    const toDo = within(screen.getByRole("region", { name: "To do" }));
    expect(toDo.getByRole("heading", { name: "Nothing needs your attention today" })).toBeVisible();
    fireEvent.click(toDo.getByRole("button", { name: "All questionnaires" }));
    expect(callbacks.onOpenQuestionnaires).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Read shared summary" })).not.toBeInTheDocument();
    const synthesis = within(screen.getByRole("region", { name: "Key synthesis" }));
    expect(synthesis.getByText(/There are no questionnaires or tasks to complete for Priya/)).toBeVisible();
    fireEvent.click(synthesis.getByRole("button", { name: "View your story" }));
    expect(callbacks.onOpenUnderstanding).toHaveBeenCalledOnce();
    const review = within(screen.getByRole("complementary", { name: "Next review" }));
    expect(review.getByText("No date recorded")).toBeVisible();
    expect(review.getByText("Your next review date will appear here when it is recorded.")).toBeVisible();
    fireEvent.click(review.getByRole("button", { name: "View reviews" }));
    expect(callbacks.onOpenReviews).toHaveBeenCalledOnce();
    const goals = within(screen.getByRole("article", { name: "Your goals" }));
    expect(goals.getByRole("heading", { name: "Start with what matters to your family" })).toBeVisible();
    fireEvent.click(goals.getByRole("button", { name: "Set a goal" }));
    expect(screen.getByRole("dialog", { name: "Set a goal" })).toBeVisible();
    expect(callbacks.onOpenPriorities).not.toHaveBeenCalled();
  });

  it("shows only a current goal for the selected child and opens its update editor on Home", () => {
    const goal = { id: "morning", patientId: "patient-priya", title: "Morning routine", description: "Leave time for breakfast", ownerType: "family_defined", measurementType: "numeric", unit: "mornings", targetDate: null, status: "active" };
    hook.state.personalisedGoals = [goal, { ...goal, id: "earlier", title: "Earlier goal", status: "achieved" }, { ...goal, id: "other", patientId: "other-child", title: "Other child's goal" }];
    hook.state.goalStatusEvents = [{ id: "other-status", patientId: "other-child", goalId: goal.id, toStatus: "closed", createdAt: "2099-01-01T00:00:00Z" }];
    const callbacks = overview();
    const goals = within(screen.getByRole("article", { name: "Your goals" }));
    expect(goals.getByRole("heading", { name: "Morning routine" })).toBeVisible();
    expect(goals.getByText("Family defined")).toBeVisible();
    for (const text of ["Earlier goal", "Other child's goal"]) expect(goals.queryByText(text)).not.toBeInTheDocument();
    fireEvent.click(goals.getByRole("button", { name: "Update goal" }));
    expect(screen.getByRole("dialog", { name: "Update Morning routine" })).toBeVisible();
    expect(callbacks.onOpenPriorities).not.toHaveBeenCalled();
  });
});
