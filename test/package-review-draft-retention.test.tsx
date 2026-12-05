import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PatientEvidencePanel } from "../src/app/PatientEvidencePanel";
import { initialDemoState } from "../src/data/fixtures";
import type { EvidenceImportItem, StoredEvidenceImport } from "../src/domain/model";
let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/app/QuestionnairesDialog", () => ({ QuestionnairesDialog: () => null }));
vi.mock("../src/app/MeasurementPanel", () => ({ MeasurementPanel: () => null }));
vi.mock("../src/app/ConsolidatedMeasurements", () => ({ CombinedMeasurementResultChart: () => null }));
const patientId = "draft-retention-child";
const savedPackage: StoredEvidenceImport = { id: "draft-package", packageId: "source-package", patientId, sourceSystem: "synthetic-source", sourceRecordId: "source-record", sourceVersion: "3", importedAt: "2026-12-01T10:00:00Z", importedBy: "reviewer-a", originalPackage: { items: [{ sourceItemId: "source-item", payload: { summary: "Original synthetic source summary" } }] } };
function item(additions: Partial<EvidenceImportItem> = {}): EvidenceImportItem {
  return { id: "draft-source-item", evidenceImportId: "draft-package", patientId, sourceItemId: "source-item", sourceVersion: "4", category: "historical_observation", sourceStatus: "final", observedAt: "2026-11-20T09:00:00Z", recordedAt: "2026-11-21T10:00:00Z", informant: { role: "parent", displayLabel: "Source caregiver" }, provenance: "observation_note", collectedState: "answered", verification: "reported", payload: { summary: "Original synthetic source summary" }, instrumentSnapshot: {}, responseSnapshot: [], documentSnapshot: {}, supersedesSourceItemId: null, relevanceStatus: "not_reviewed", relevanceNote: "", reviewedAt: null, ...additions };
}
function open(version = "3") {
  const history = screen.getByRole("button", { name: /^History for Evidence package/ });
  if (history.getAttribute("aria-expanded") !== "true") fireEvent.click(history);
  const summary = screen.getByText(`synthetic-source · version ${version}`);
  if (!summary.closest("details")!.open) fireEvent.click(summary);
  return within(summary.closest("details")!);
}
function hide() {
  fireEvent.change(screen.getByRole("searchbox", { name: "Search results" }), { target: { value: "no matching source" } });
  expect(screen.queryByRole("article", { name: "Imported source item source-item" })).not.toBeInTheDocument();
}
function restore() { fireEvent.click(screen.getByRole("button", { name: "Clear filters" })); }
beforeEach(() => {
  const state = structuredClone(initialDemoState);
  state.measurementResults = []; state.measurementImports = [];
  state.evidenceImports = [structuredClone(savedPackage)]; state.evidenceImportItems = [item()];
  hook = { state, user: { id: "reviewer-a", role: "clinician", status: "approved" }, reviewEvidenceImportItem: vi.fn().mockResolvedValue(undefined) };
});
describe("Results package review drafts", () => {
  it("retains typed reasons across search removal without changing sources or storing browser data", () => {
    const source = structuredClone(hook.state.evidenceImports), items = structuredClone(hook.state.evidenceImportItems);
    const storageWrite = vi.spyOn(Storage.prototype, "setItem");
    render(<PatientEvidencePanel patientId={patientId} />);
    fireEvent.change(open().getByLabelText("Reason for update or gap"), { target: { value: "Keep this unsaved source-review reason" } });
    hide(); restore();
    expect(open().getByLabelText("Reason for update or gap")).toHaveValue("Keep this unsaved source-review reason");
    expect(hook.reviewEvidenceImportItem).not.toHaveBeenCalled();
    expect(hook.state.evidenceImports).toEqual(source); expect(hook.state.evidenceImportItems).toEqual(items);
    expect(storageWrite).not.toHaveBeenCalled();
  });
  it("keeps package-version and item drafts separate after their shared row remounts", () => {
    hook.state.evidenceImports.push({ ...savedPackage, id: "older-package", packageId: "older-source", sourceVersion: "2", importedAt: "2026-11-01T10:00:00Z" });
    hook.state.evidenceImportItems.push(item({ id: "older-item", evidenceImportId: "older-package", sourceItemId: "older-source-item" }), item({ id: "second-item", sourceItemId: "second-source-item" }));
    render(<PatientEvidencePanel patientId={patientId} />);
    const fields = open().getAllByRole("textbox", { name: "Reason for update or gap" });
    fireEvent.change(fields[0], { target: { value: "Latest first item" } }); fireEvent.change(fields[1], { target: { value: "Latest second item" } });
    fireEvent.change(open("2").getByLabelText("Reason for update or gap"), { target: { value: "Older package" } });
    hide(); restore();
    expect(open().getByDisplayValue("Latest first item")).toBeVisible(); expect(open().getByDisplayValue("Latest second item")).toBeVisible();
    expect(open("2").getByLabelText("Reason for update or gap")).toHaveValue("Older package");
  });
  it("does not reuse a draft when a stored item id acquires a different source version", () => {
    const view = render(<PatientEvidencePanel patientId={patientId} />);
    fireEvent.change(open().getByLabelText("Reason for update or gap"), { target: { value: "Version four draft" } }); hide();
    hook.state.evidenceImportItems = [item({ sourceVersion: "5", relevanceNote: "Recorded version five reason" })];
    view.rerender(<PatientEvidencePanel patientId={patientId} />); restore();
    expect(open().getByLabelText("Reason for update or gap")).toHaveValue("Recorded version five reason");
    expect(screen.queryByDisplayValue("Version four draft")).not.toBeInTheDocument();
  });
  it("discards drafts when the patient changes, even when package and item ids are reused", () => {
    const view = render(<PatientEvidencePanel patientId={patientId} />);
    fireEvent.change(open().getByLabelText("Reason for update or gap"), { target: { value: "First patient's draft" } });
    hook.state.evidenceImports = [{ ...savedPackage, patientId: "other-child" }]; hook.state.evidenceImportItems = [item({ patientId: "other-child", relevanceNote: "Other patient's saved reason" })];
    view.rerender(<PatientEvidencePanel patientId="other-child" />);
    expect(open().getByLabelText("Reason for update or gap")).toHaveValue("Other patient's saved reason");
    hook.state.evidenceImports = [structuredClone(savedPackage)]; hook.state.evidenceImportItems = [item()];
    view.rerender(<PatientEvidencePanel patientId={patientId} />); expect(open().getByLabelText("Reason for update or gap")).toHaveValue("");
  });
  it("discards drafts on reviewer or role changes and keeps family readers free of review controls", () => {
    const view = render(<PatientEvidencePanel patientId={patientId} />);
    fireEvent.change(open().getByLabelText("Reason for update or gap"), { target: { value: "First clinician's draft" } });
    hook.user = { id: "reviewer-b", role: "clinician" }; view.rerender(<PatientEvidencePanel patientId={patientId} />);
    expect(open().getByLabelText("Reason for update or gap")).toHaveValue("");
    fireEvent.change(open().getByLabelText("Reason for update or gap"), { target: { value: "Second clinician's draft" } });
    hook.user = { id: "reviewer-b", role: "family" }; view.rerender(<PatientEvidencePanel patientId={patientId} />);
    expect(open().queryByLabelText("Reason for update or gap")).not.toBeInTheDocument();
    hook.user = { id: "reviewer-a", role: "clinician" }; view.rerender(<PatientEvidencePanel patientId={patientId} />);
    expect(open().getByLabelText("Reason for update or gap")).toHaveValue("");
  });
  it("retains the pending package lock across filtering and shows confirmation after remount", async () => {
    let resolve!: () => void; hook.reviewEvidenceImportItem.mockImplementation(() => new Promise<void>((done) => { resolve = done; }));
    hook.state.evidenceImportItems.push(item({ id: "second-item", sourceItemId: "second-source-item" }));
    render(<PatientEvidencePanel patientId={patientId} />);
    const row = within(open().getByRole("article", { name: "Imported source item source-item" }));
    fireEvent.change(row.getByLabelText("Reason for update or gap"), { target: { value: "Pending reason retained" } }); fireEvent.click(row.getByRole("button", { name: "Needs updating" }));
    hide(); restore(); const reopened = open();
    expect(reopened.getByDisplayValue("Pending reason retained")).toBeDisabled();
    reopened.getAllByRole("button", { name: "Still relevant" }).forEach((button) => expect(button).toBeDisabled());
    fireEvent.click(reopened.getAllByRole("button", { name: "Still relevant" })[1]);
    expect(hook.reviewEvidenceImportItem).toHaveBeenCalledExactlyOnceWith("draft-source-item", "requires_update", "Pending reason retained");
    await act(async () => { resolve(); });
    expect(reopened.getByText("Source review recorded. The original imported evidence is unchanged.")).toBeVisible(); expect(reopened.getByDisplayValue("Pending reason retained")).toBeEnabled();
  });
  it("retains failure feedback and its reason when a save fails while the row is filtered out", async () => {
    let reject!: (error: Error) => void; hook.reviewEvidenceImportItem.mockImplementationOnce(() => new Promise<void>((_done, fail) => { reject = fail; }));
    render(<PatientEvidencePanel patientId={patientId} />);
    fireEvent.change(open().getByLabelText("Reason for update or gap"), { target: { value: "Unconfirmed save reason" } }); fireEvent.click(open().getByRole("button", { name: "Missing" })); hide();
    await act(async () => { reject(new Error("Synthetic interrupted save")); }); restore(); const reopened = open();
    expect(reopened.getByLabelText("Reason for update or gap")).toHaveValue("Unconfirmed save reason"); expect(reopened.getByRole("alert")).toHaveTextContent("Synthetic interrupted save");
    fireEvent.click(reopened.getByRole("button", { name: "Missing" })); await waitFor(() => expect(hook.reviewEvidenceImportItem).toHaveBeenCalledTimes(2));
    await reopened.findByText("Source review recorded. The original imported evidence is unchanged.");
  });
  it("isolates an old pending promise from a new reviewer's draft", async () => {
    let resolve!: () => void; hook.reviewEvidenceImportItem.mockImplementationOnce(() => new Promise<void>((done) => { resolve = done; }));
    const view = render(<PatientEvidencePanel patientId={patientId} />); fireEvent.click(open().getByRole("button", { name: "Still relevant" }));
    hook.user = { id: "reviewer-b", role: "clinician" }; view.rerender(<PatientEvidencePanel patientId={patientId} />); const next = open();
    expect(next.getByLabelText("Reason for update or gap")).toBeEnabled(); fireEvent.change(next.getByLabelText("Reason for update or gap"), { target: { value: "New reviewer's draft" } });
    await act(async () => { resolve(); }); expect(next.getByLabelText("Reason for update or gap")).toHaveValue("New reviewer's draft");
    expect(next.queryByText("Source review recorded. The original imported evidence is unchanged.")).not.toBeInTheDocument();
  });
});
