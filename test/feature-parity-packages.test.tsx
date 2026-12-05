import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EvidencePackageHistory } from "../src/app/EvidencePackageHistory";
import { initialDemoState } from "../src/data/fixtures";
import type { EvidenceImportItem, StoredEvidenceImport } from "../src/domain/model";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

const patientId = "package-review-child";
const savedPackage: StoredEvidenceImport = {
  id: "stored-package", packageId: "source-package", patientId, sourceSystem: "synthetic-source", sourceRecordId: "source-record", sourceVersion: "3",
  importedAt: "2026-12-01T10:00:00Z", importedBy: "reviewing-clinician",
  originalPackage: { sharingAuthorisation: { reference: "original-sharing-reference" }, seal: { version: 2, manifestHash: "original-checksum" }, items: [{ sourceItemId: "source-item", payload: { summary: "Original synthetic source summary" } }] },
};

function item(additions: Partial<EvidenceImportItem> = {}): EvidenceImportItem {
  return {
    id: "stored-source-item", evidenceImportId: "stored-package", patientId, sourceItemId: "source-item", sourceVersion: "4", category: "historical_observation", sourceStatus: "final",
    observedAt: "2026-11-20T09:00:00Z", recordedAt: "2026-11-21T10:00:00Z", informant: { role: "parent", displayLabel: "Original parent informant" }, provenance: "observation_note",
    collectedState: "answered", verification: "reported", payload: { summary: "Original synthetic source summary" }, instrumentSnapshot: {}, responseSnapshot: [], documentSnapshot: {}, supersedesSourceItemId: null,
    relevanceStatus: "not_reviewed", relevanceNote: "", reviewedAt: null, ...additions,
  };
}

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  state.evidenceImportItems = [item()];
  hook = { state, user: { id: "reviewing-clinician", role: "clinician", status: "approved" }, reviewEvidenceImportItem: vi.fn().mockResolvedValue(undefined) };
});

function openPackage(record: StoredEvidenceImport = savedPackage) {
  render(<EvidencePackageHistory item={record} patientId={patientId} />);
  fireEvent.click(screen.getByText(`${record.sourceSystem} · version ${record.sourceVersion}`));
  return within(screen.getByRole("article", { name: "Imported source item source-item" }));
}

describe("Restored Evidence Package review", () => {
  it("keeps source dates, informant, version and immutable snapshots available without mixing patients or packages", async () => {
    hook.state.evidenceImportItems.push(item({ id: "other-patient", patientId: "another-child", payload: { summary: "Another child's source" } }));
    hook.state.evidenceImportItems.push(item({ id: "other-package", evidenceImportId: "another-package", payload: { summary: "Another package's source" } }));
    const packageBefore = structuredClone(savedPackage.originalPackage);
    const itemsBefore = structuredClone(hook.state.evidenceImportItems);
    const row = openPackage();
    expect(row.getByText("Original parent informant")).toBeVisible();
    expect(screen.queryByText("Another child's source")).not.toBeInTheDocument();
    expect(screen.queryByText("Another package's source")).not.toBeInTheDocument();
    expect(row.getByText("Original synthetic source summary")).toBeVisible();
    expect(row.getByText("20 Nov 2026").closest("time")).toHaveAttribute("datetime", "2026-11-20T09:00:00Z");
    expect(row.getByText("21 Nov 2026").closest("time")).toHaveAttribute("datetime", "2026-11-21T10:00:00Z");
    fireEvent.click(row.getByRole("button", { name: /^Original source details for/ }));
    expect(row.getByText("source-item · version 4")).toBeVisible();
    expect(screen.getByText(/Sharing reference: original-sharing-reference/)).toBeVisible();
    fireEvent.click(row.getByRole("button", { name: "Still relevant" }));
    await screen.findByText("Source review recorded. The original imported evidence is unchanged.");
    expect(hook.reviewEvidenceImportItem).toHaveBeenCalledExactlyOnceWith("stored-source-item", "relevant");
    expect(savedPackage.originalPackage).toEqual(packageBefore);
    expect(hook.state.evidenceImportItems).toEqual(itemsBefore);
  });

  it("requires a non-blank reason for update and missing decisions and sends the original operation arguments", async () => {
    const row = openPackage();
    const reason = row.getByLabelText("Reason for update or gap");
    expect(row.getByRole("button", { name: "Needs updating" })).toBeDisabled();
    expect(row.getByRole("button", { name: "Missing" })).toBeDisabled();
    fireEvent.change(reason, { target: { value: "   " } });
    expect(row.getByRole("button", { name: "Missing" })).toBeDisabled();
    fireEvent.change(reason, { target: { value: "An updated source contribution is required" } });
    fireEvent.click(row.getByRole("button", { name: "Needs updating" }));
    await waitFor(() => expect(hook.reviewEvidenceImportItem).toHaveBeenCalledExactlyOnceWith("stored-source-item", "requires_update", "An updated source contribution is required"));
    await screen.findByText("Source review recorded. The original imported evidence is unchanged.");
    fireEvent.click(row.getByRole("button", { name: "Missing" }));
    await waitFor(() => expect(hook.reviewEvidenceImportItem).toHaveBeenLastCalledWith("stored-source-item", "missing", "An updated source contribution is required"));
  });

  it("prevents duplicate and concurrent package review submissions while one is pending", async () => {
    let resolve!: () => void;
    hook.reviewEvidenceImportItem.mockImplementation(() => new Promise<void>((done) => { resolve = done; }));
    hook.state.evidenceImportItems.push(item({ id: "second-source-item", sourceItemId: "second-item", payload: { summary: "Second synthetic source summary" } }));
    const row = openPackage();
    fireEvent.click(row.getByRole("button", { name: "Still relevant" }));
    fireEvent.click(row.getByRole("button", { name: "Still relevant" }));
    const other = within(screen.getByRole("article", { name: "Imported source item second-item" }));
    expect(other.getByRole("button", { name: "Still relevant" })).toBeDisabled();
    expect(row.getByLabelText("Reason for update or gap")).toBeDisabled();
    expect(screen.getByRole("article", { name: "Imported source item source-item" })).toHaveAttribute("aria-busy", "true");
    expect(hook.reviewEvidenceImportItem).toHaveBeenCalledTimes(1);
    await act(async () => { resolve(); });
    expect(row.getByRole("button", { name: "Still relevant" })).toBeEnabled();
    expect(other.getByRole("button", { name: "Still relevant" })).toBeEnabled();
  });

  it("reports an unconfirmed save without losing the typed reason and permits an explicit retry", async () => {
    hook.reviewEvidenceImportItem.mockRejectedValueOnce(new Error("Synthetic network failure"));
    const row = openPackage();
    fireEvent.change(row.getByLabelText("Reason for update or gap"), { target: { value: "Keep this source-review reason" } });
    fireEvent.click(row.getByRole("button", { name: "Needs updating" }));
    expect(await row.findByRole("alert")).toHaveTextContent("could not confirm that this source review was saved");
    expect(row.getByRole("alert")).toHaveTextContent("Synthetic network failure");
    expect(row.getByLabelText("Reason for update or gap")).toHaveValue("Keep this source-review reason");
    expect(row.getByRole("button", { name: "Needs updating" })).toBeEnabled();
    fireEvent.click(row.getByRole("button", { name: "Needs updating" }));
    await row.findByText("Source review recorded. The original imported evidence is unchanged.");
    expect(hook.reviewEvidenceImportItem).toHaveBeenCalledTimes(2);
  });

  it("lets family readers inspect provider-supplied source items without clinician review controls", () => {
    hook.user = { id: "family-reader", role: "family", status: "active" };
    const row = openPackage();
    expect(row.getByText("Original synthetic source summary")).toBeVisible();
    expect(row.queryByRole("button", { name: "Still relevant" })).not.toBeInTheDocument();
    expect(row.queryByRole("button", { name: "Needs updating" })).not.toBeInTheDocument();
    expect(row.queryByRole("button", { name: "Missing" })).not.toBeInTheDocument();
    expect(row.queryByLabelText("Reason for update or gap")).not.toBeInTheDocument();
    expect(hook.reviewEvidenceImportItem).not.toHaveBeenCalled();
  });

  it("retains the saved review note and starts a different package with its own reason", () => {
    hook.state.evidenceImportItems = [item({ relevanceNote: "Previously recorded source-review reason", relevanceStatus: "requires_update", reviewedAt: "2026-12-02T10:00:00Z" })];
    const view = render(<EvidencePackageHistory item={savedPackage} patientId={patientId} />);
    fireEvent.click(screen.getByText("synthetic-source · version 3"));
    const reason = screen.getByLabelText("Reason for update or gap");
    expect(reason).toHaveValue("Previously recorded source-review reason");
    fireEvent.change(reason, { target: { value: "Unsubmitted local reason" } });
    hook.state.evidenceImportItems = [item({ id: "replacement-item", evidenceImportId: "replacement-package", relevanceNote: "The replacement package's reason" })];
    view.rerender(<EvidencePackageHistory item={{ ...savedPackage, id: "replacement-package", sourceVersion: "4" }} patientId={patientId} />);
    fireEvent.click(screen.getByText("synthetic-source · version 4"));
    expect(screen.getByLabelText("Reason for update or gap")).toHaveValue("The replacement package's reason");
    expect(screen.queryByDisplayValue("Unsubmitted local reason")).not.toBeInTheDocument();
  });

  it("does not render a package attributed to another patient", () => {
    const view = render(<EvidencePackageHistory item={{ ...savedPackage, patientId: "another-child" }} patientId={patientId} />);
    expect(view.container).toBeEmptyDOMElement();
    expect(hook.reviewEvidenceImportItem).not.toHaveBeenCalled();
  });
});
import "@testing-library/jest-dom/vitest";
