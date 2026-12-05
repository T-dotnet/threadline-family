import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import type { ReviewReport } from "../src/domain/model";
import { downloadReviewPdf } from "../src/domain/review";
import { FamilyReviewSummaries } from "../src/app/FamilyReviewSummaries";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));
vi.mock("../src/domain/review", async (original) => ({ ...await original<typeof import("../src/domain/review")>(), downloadReviewPdf: vi.fn() }));

function report(id: string, overrides: Partial<ReviewReport> = {}): ReviewReport {
  return { id, patientId: "patient-priya", reviewId: "review-ui", audience: "family", version: 2, status: "approved", title: `Summary ${id}`, documentType: "family_summary", templateKey: "ui-fixture", templateVersion: 1,
    content: { familyNarrative: "Recorded family perspective.\nA second original line.", actions: "An agreed action in the original words.", familyNextSteps: "The next step in the original words." }, sourceSnapshot: {}, generationProvenance: {}, reviewerId: "clinician-maya", authorId: "clinician-maya", approvedBy: "clinician-maya", evidenceSnapshot: [], approvedAt: "2026-11-27T00:00:00Z", supersedesId: null, revokedAt: null, revocationReason: "", sharingStatus: "shared", sharedAt: "2026-11-28T00:00:00Z", sharedBy: "clinician-maya", createdAt: "2026-11-27T00:00:00Z", ...overrides };
}
beforeEach(() => {
  vi.mocked(downloadReviewPdf).mockReset().mockResolvedValue(undefined);
  hook = { state: structuredClone(initialDemoState) };
});

describe("Reviews shared-summary presentation", () => {
  it("opens and focuses the selected shared report with original content and source facts", () => {
    hook.state.reviewReports = [report("old"), report("current", { supersedesId: "old" }), report("withheld", { sharingStatus: "withheld" }), report("draft", { status: "draft" }), report("other-child", { patientId: "another-child" })];
    const { container } = render(<FamilyReviewSummaries patientId="patient-priya" openId="current" />);
    expect(screen.getByRole("heading", { name: "Summary current" })).toBeVisible();
    expect(screen.getByText(/Recorded family perspective/).textContent).toBe("Recorded family perspective.\nA second original line.");
    expect(screen.getByText("28 Nov 2026")).toBeVisible();
    expect(screen.getByText("Version 2")).toBeVisible();
    expect(screen.getByText("Approved")).toBeVisible();
    expect(screen.getByText("Agreed actions")).toBeVisible();
    expect(screen.getByText("An agreed action in the original words.")).toBeVisible();
    expect(screen.getByText("What happens next")).toBeVisible();
    expect(screen.getByText("The next step in the original words.")).toBeVisible();
    for (const id of ["old", "withheld", "draft", "other-child"]) expect(screen.queryByText(`Summary ${id}`)).not.toBeInTheDocument();
    const disclosure = container.querySelector("details")!;
    expect(disclosure.open).toBe(true);
    expect(disclosure.querySelector("summary")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Download summary PDF" })).toBeVisible();
  });

  it("spaces explicitly attributed actions without changing source wording or continuation lines", () => {
    const actions = "Family: bring the next set of notes.\nKeep their original dates.\nClinician: bring together the available information.";
    const current = report("current"); current.content.actions = actions;
    hook.state.reviewReports = [current];
    const { container } = render(<FamilyReviewSummaries patientId="patient-priya" openId="current" />);
    const entries = container.querySelector(".family-review-action-entries")!;
    expect(entries.textContent).toBe(actions);
    expect(entries.querySelectorAll("p")).toHaveLength(2);
    expect(Array.from(entries.querySelectorAll("strong")).map((label) => label.textContent)).toEqual(["Family:", "Clinician:"]);
    expect(entries.querySelector("p")).toHaveTextContent("Keep their original dates.");
  });

  it("prevents duplicate downloads and retains an explicit recoverable PDF error", async () => {
    const current = report("current"); hook.state.reviewReports = [current];
    let reject!: (error: Error) => void;
    vi.mocked(downloadReviewPdf).mockImplementationOnce(() => new Promise<void>((_, fail) => { reject = fail; }));
    render(<FamilyReviewSummaries patientId="patient-priya" openId="current" />);
    fireEvent.click(screen.getByRole("button", { name: "Download summary PDF" }));
    const pending = screen.getByRole("button", { name: "Preparing PDF..." });
    expect(pending).toBeDisabled(); expect(pending).toHaveAttribute("aria-busy", "true");
    fireEvent.click(pending); expect(downloadReviewPdf).toHaveBeenCalledOnce();
    await act(async () => reject(new Error("Synthetic PDF failure")));
    expect(screen.getByRole("alert")).toHaveTextContent("The summary could not be downloaded. Please try again.");
    fireEvent.click(screen.getByRole("button", { name: "Download summary PDF" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(downloadReviewPdf).toHaveBeenCalledTimes(2);
    expect(downloadReviewPdf).toHaveBeenLastCalledWith(current, expect.objectContaining({ id: "patient-priya" }), expect.any(String));
  });
});
