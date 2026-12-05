import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { DemoState } from "../src/domain/model";
import { ClinicalReviewWorkflow } from "../src/app/ClinicalReviewWorkflow";
import { beforeAppNavigation } from "../src/app/app-navigation";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

const patientId = "patient-priya";
beforeEach(() => {
  const state: DemoState = structuredClone(initialDemoState);
  state.reviewInstances = [{
    id: "draft-review", patientId, reviewerId: "clinician-maya", reviewType: "continuing_care", status: "in_progress",
    configurationKey: "draft-test", configurationVersion: 1, scheduledOn: "2026-12-02", startedAt: "2026-12-02T00:00:00Z",
    approvedAt: null, previousReviewId: null, preparationSnapshot: {}, createdAt: "2026-12-02T00:00:00Z",
  }];
  state.reviewSections = [];
  state.reviewReports = [];
  hook = { state, user: { id: "clinician-maya", role: "clinician" }, saveReviewSection: vi.fn().mockResolvedValue(undefined) };
});

function openFindings(onClose = vi.fn()) {
  render(<ClinicalReviewWorkflow patientId={patientId} onClose={onClose} />);
  fireEvent.click(within(screen.getByRole("navigation", { name: "Review section" })).getByRole("button", { name: "Clinical findings and decisions" }));
  return screen.getByRole("textbox", { name: "Clinician findings" });
}

describe("Clinical review draft protection", () => {
  it("keeps a draft through Next, Previous and direct section navigation", () => {
    const input = openFindings();
    fireEvent.change(input, { target: { value: "Unfinished synthetic review note" } });
    fireEvent.click(screen.getByRole("button", { name: "Next section" }));
    expect(screen.getByRole("heading", { name: "Agreed actions and next review" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByRole("textbox", { name: "Clinician findings" })).toHaveValue("Unfinished synthetic review note");
    const nav = screen.getByRole("navigation", { name: "Review section" });
    fireEvent.click(within(nav).getByRole("button", { name: "Review preparation" }));
    fireEvent.click(within(nav).getByRole("button", { name: /Clinical findings and decisions/ }));
    expect(screen.getByRole("textbox", { name: "Clinician findings" })).toHaveValue("Unfinished synthetic review note");
    expect(screen.getByText(/Your draft is kept while you move between sections/)).toBeVisible();
    expect(hook.saveReviewSection).not.toHaveBeenCalled();
  });

  it("keeps a native date-input draft while moving between sections", () => {
    render(<ClinicalReviewWorkflow patientId={patientId} onClose={vi.fn()} />);
    const nav = screen.getByRole("navigation", { name: "Review section" });
    fireEvent.click(within(nav).getByRole("button", { name: "Agreed actions and next review" }));
    fireEvent.input(screen.getByLabelText("Next review date"), { target: { value: "2026-12-20" } });
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    fireEvent.click(screen.getByRole("button", { name: "Next section" }));
    expect(screen.getByLabelText("Next review date")).toHaveValue("2026-12-20");
  });

  it("protects Back to Reviews, application navigation and reload while dirty", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const onClose = vi.fn();
    fireEvent.change(openFindings(onClose), { target: { value: "A draft to keep" } });
    fireEvent.click(screen.getByRole("button", { name: "Back to Reviews" }));
    expect(onClose).not.toHaveBeenCalled();
    const navigation = new Event(beforeAppNavigation, { cancelable: true });
    window.dispatchEvent(navigation);
    expect(navigation.defaultPrevented).toBe(true);
    const unloading = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unloading);
    expect(unloading.defaultPrevented).toBe(true);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Back to Reviews" }));
    expect(onClose).toHaveBeenCalledOnce();
    confirm.mockRestore();
  });

  it("does not generate or approve reports with unsaved section edits", () => {
    fireEvent.change(openFindings(), { target: { value: "Not ready to generate" } });
    fireEvent.click(within(screen.getByRole("navigation", { name: "Review section" })).getByRole("button", { name: "Review and approve report" }));
    expect(screen.getByText(/Save them before generating or approving reports/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Generate draft reports" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Return to unsaved section" }));
    expect(screen.getByRole("textbox", { name: "Clinician findings" })).toHaveValue("Not ready to generate");
  });

  it("keeps failed drafts and only clears the guard after an acknowledged save", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    hook.saveReviewSection.mockRejectedValueOnce(new Error("Synthetic save failed"));
    const onClose = vi.fn();
    fireEvent.change(openFindings(onClose), { target: { value: "Retry this draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Save section" }));
    await screen.findByText("Synthetic save failed");
    expect(screen.getByRole("textbox", { name: "Clinician findings" })).toHaveValue("Retry this draft");
    fireEvent.click(screen.getByRole("button", { name: "Back to Reviews" }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save section" }));
    await waitFor(() => expect(screen.getByText("Section saved. You can leave and resume this review.")).toBeVisible());
    confirm.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Back to Reviews" }));
    expect(confirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledOnce();
    expect(hook.saveReviewSection).toHaveBeenLastCalledWith("draft-review", "findings", "reviewed", expect.objectContaining({ findings: "Retry this draft" }), expect.any(Array), "");
    confirm.mockRestore();
  });

  it("prevents duplicate submission and leaving during an unresolved save", async () => {
    let resolve!: () => void;
    hook.saveReviewSection.mockImplementation(() => new Promise<void>((done) => { resolve = done; }));
    const onClose = vi.fn();
    const input = openFindings(onClose);
    fireEvent.change(input, { target: { value: "Pending draft" } });
    const form = input.closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(hook.saveReviewSection).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Back to Reviews" })).toBeDisabled();
    expect(input).toBeDisabled();
    const navigation = new Event(beforeAppNavigation, { cancelable: true });
    window.dispatchEvent(navigation);
    expect(navigation.defaultPrevented).toBe(true);
    await act(async () => resolve());
  });

  it("requires a next review date for a reviewed section and explains unfinished drafts", () => {
    render(<ClinicalReviewWorkflow patientId={patientId} onClose={vi.fn()} />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Review section" })).getByRole("button", { name: "Agreed actions and next review" }));
    const date = screen.getByLabelText("Next review date");
    expect(date).toBeRequired();
    expect(screen.getByText(/Required to complete the review and generate reports/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Save section" }));
    expect(hook.saveReviewSection).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("combobox", { name: "Section status" }), { target: { value: "in_progress" } });
    expect(date).not.toBeRequired();
    fireEvent.change(screen.getByRole("combobox", { name: "Section status" }), { target: { value: "reviewed" } });
    expect(date).toBeRequired();
  });
});
