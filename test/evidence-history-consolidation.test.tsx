import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { additionalEvidenceEntries, EvidenceHistoryEntry } from "../src/app/EvidenceResultsHistory";
import { MeasurementPanel } from "../src/app/MeasurementPanel";
import { RequestMeasureAction } from "../src/app/RequestMeasureAction";
import { initialDemoState } from "../src/data/fixtures";
import { syntheticNavigatorEvidencePackage, syntheticSnap5Exchange } from "../src/data/import-fixtures";
import type { StoredMeasurementImport } from "../src/domain/model";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/app/NavigatorEvidenceImport", () => ({ NavigatorEvidenceImport: ({ onBusyChange }: { onBusyChange?(busy: boolean): void }) => <div data-testid="navigator-transfer">Navigator test connection<button onClick={() => {
    onBusyChange?.(true);
    void Promise.resolve().then(() => { window.history.replaceState({}, "", window.location.pathname + window.location.hash); onBusyChange?.(false); });
  }}>Simulate authorised preview</button></div> }));
const patientId = "history-consolidation-child";

function imported(id: string, date = "2026-11-20T09:00:00Z", sourceId = "source-parent", version = "1"): StoredMeasurementImport {
  const source = structuredClone(syntheticSnap5Exchange) as any;
  source.sourceRecordId = `source-${id}`;
  source.measuredAt = date;
  source.instrument.version = version;
  source.informant.sourceId = sourceId;
  source.informant.displayLabel = sourceId === "source-parent" ? "Parent contribution" : "Another parent";
  return { importId: id, patientId, instrumentKey: source.instrument.key, instrumentVersion: version, respondent: "parent", importedAt: "2026-12-02T00:00:00Z", importedBy: "history-clinician", originalImport: source };
}

beforeEach(() => {
  const state: any = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId }];
  state.measurementResults = []; state.measurementImports = []; state.evidenceImports = []; state.evidenceImportItems = []; state.measurementBaselines = [];
  hook = { state, user: { id: "history-clinician", role: "clinician" }, confirmMeasurementBaseline: vi.fn().mockResolvedValue(undefined), importMeasurement: vi.fn(), importEvidencePackage: vi.fn() };
  window.history.replaceState({}, "", "/");
});

afterEach(() => { vi.unstubAllEnvs(); window.history.replaceState({}, "", "/"); });

describe("Consolidated Results history continuity", () => {
  it("groups compatible imported records once and preserves different raters, versions and patients", () => {
    const current = imported("current");
    hook.state.measurementImports = [current, imported("older", "2026-10-01T00:00:00Z"), current, imported("other-rater", undefined, "another-parent"), imported("other-version", undefined, "source-parent", "2"), { ...imported("foreign"), patientId: "another-child" }];
    const entries = additionalEvidenceEntries(hook.state, patientId);
    expect(entries).toHaveLength(3);
    const group = entries.find((entry) => entry.kind === "import" && entry.imports.length === 2)!;
    expect(group.kind === "import" && group.imports.map((item) => item.importId)).toEqual(["current", "older"]);
    const onViewImport = vi.fn();
    render(<ul><EvidenceHistoryEntry entry={group} patientId={patientId} onViewImport={onViewImport} onViewResponses={vi.fn()} /></ul>);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^History for/ }));
    expect(screen.getByRole("table")).toBeVisible();
    expect(screen.getAllByRole("row")).toHaveLength(3);
    const selected = screen.getByRole("button", { name: /View responses.*1 Oct 2026/ });
    fireEvent.click(selected);
    expect(onViewImport).toHaveBeenCalledExactlyOnceWith("older", selected);
    expect(hook.confirmMeasurementBaseline).not.toHaveBeenCalled();
  });

  it("opens only the exact imported submission, retaining responses, source dates and baseline decisions", async () => {
    hook.state.measurementImports = [imported("chosen"), imported("unrelated", "2026-10-01T00:00:00Z")];
    render(<MeasurementPanel patientId={patientId} sections="history" showPlan={false} importId="chosen" />);
    const timeline = screen.getByRole("list", { name: "Measurement history" });
    expect(within(timeline).getAllByRole("listitem")).toHaveLength(1);
    expect(timeline).toHaveTextContent("Record reference: chosen");
    expect(timeline).not.toHaveTextContent("Record reference: unrelated");
    expect(timeline.querySelector("time")).toHaveAttribute("datetime", "2026-11-20T09:00:00Z");
    expect(timeline).toHaveTextContent("synthetic-sharing-authorisation-snap5-001");
    fireEvent.click(screen.getByText("Inspect original responses"));
    expect(screen.getByText("synthetic-swan-i02")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Mark historical reference" }));
    await waitFor(() => expect(hook.confirmMeasurementBaseline).toHaveBeenCalledExactlyOnceWith(patientId, { measurementImportId: "chosen" }, "historical_reference", "Confirmed historical reference"));
    expect(screen.queryByRole("heading", { name: "Historical evidence" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preview package" })).not.toBeInTheDocument();
  });

  it("does not fall back to other imported records when a selected source belongs to another patient", () => {
    hook.state.measurementImports = [imported("own"), { ...imported("foreign"), patientId: "another-child" }];
    render(<MeasurementPanel patientId={patientId} sections="history" showPlan={false} importId="foreign" />);
    expect(screen.getByText("This submission is no longer available.")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Measurement history" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark historical reference" })).not.toBeInTheDocument();
  });

  it("retains imported History for family readers without exposing import or baseline writes", () => {
    hook.user = { id: "history-family", role: "family" };
    hook.state.measurementImports = [imported("read-only")];
    render(<MeasurementPanel patientId={patientId} sections="history" showPlan={false} importId="read-only" />);
    fireEvent.click(screen.getByText("Inspect original responses"));
    expect(screen.getByText("synthetic-swan-i01")).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(hook.confirmMeasurementBaseline).not.toHaveBeenCalled();
  });

  it("keeps package versions and every source item under one Results History entry", () => {
    const source = structuredClone(syntheticNavigatorEvidencePackage);
    const item = { id: "package-import", packageId: source.packageId, patientId, sourceSystem: source.sourceSystem, sourceRecordId: source.sourceRecordId, sourceVersion: source.sourceVersion, importedAt: "2026-12-02T00:00:00Z", importedBy: hook.user.id, originalPackage: source };
    hook.state.evidenceImports = [item, item, { ...item, id: "previous-version", packageId: "previous-package", sourceVersion: "1", importedAt: "2026-11-01T00:00:00Z" }];
    hook.state.evidenceImportItems = source.items.map((entry: any) => ({ ...entry, id: entry.sourceItemId, patientId, evidenceImportId: item.id, sourceStatus: entry.status, observedAt: entry.observedAt ?? null, relevanceStatus: "not_reviewed", relevanceNote: "", reviewedAt: null }));
    const entries = additionalEvidenceEntries(hook.state, patientId);
    expect(entries).toHaveLength(1);
    const entry = entries[0];
    expect(entry.kind === "package" && entry.packages).toHaveLength(2);
    render(<ul><EvidenceHistoryEntry entry={entry} patientId={patientId} onViewImport={vi.fn()} onViewResponses={vi.fn()} /></ul>);
    fireEvent.click(screen.getByRole("button", { name: /^History for Evidence package/ }));
    fireEvent.click(screen.getByText(`${source.sourceSystem} · version 2`));
    expect(screen.getAllByRole("article", { name: /^Imported source item/ })).toHaveLength(source.items.length);
    expect(screen.getByText("Synthetic teacher perspective retained separately.")).toBeVisible();
    expect(within(screen.getByText(`${source.sourceSystem} · version 2`).closest("details")!).getByText("synthetic-navigator-sharing-001", { exact: false })).toBeVisible();
    const reason = screen.getAllByRole("textbox", { name: "Reason for update or gap" })[0];
    fireEvent.change(reason, { target: { value: "Retain this review reason while History is collapsed" } });
    fireEvent.click(screen.getByRole("button", { name: /^History for Evidence package/ }));
    expect(reason).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /^History for Evidence package/ }));
    expect(screen.getByDisplayValue("Retain this review reason while History is collapsed")).toBeVisible();
  });

  it("keeps nonnumeric submissions discoverable without reproducing numeric result series", () => {
    const base = { sessionId: "saved-session", patientId, instrumentKey: "interface-fixture", instrumentVersion: "1", informant: "parent", observedOn: "2026-12-02", scoringKey: "fixture", scoringVersion: "1", answeredCounts: {}, calculationProvenance: {}, sourceKind: "collected" };
    hook.state.measurementResults = [{ ...base, id: "missing-score", values: {} }, { ...base, id: "numeric", values: { score: 0 } }];
    const entries = additionalEvidenceEntries(hook.state, patientId);
    expect(entries).toHaveLength(1);
    expect(entries[0].kind === "submission" && entries[0].result.id).toBe("missing-score");
  });
});

describe("One Collect evidence modal owns imports", () => {
  it("opens a returned Navigator authorisation only in the canonical collection action", () => {
    vi.stubEnv("VITE_NAVIGATOR_IMPORT_ENABLED", "true");
    window.history.replaceState({}, "", "/?navigator_request=return-request&navigator_code=return-code");
    render(<><RequestMeasureAction patientId={patientId} handleNavigatorReturn /><RequestMeasureAction patientId={patientId} mode="import" /></>);
    const dialog = screen.getByRole("dialog", { name: "Collect evidence" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(within(dialog).getByRole("tab", { name: "Import evidence" })).toHaveAttribute("aria-selected", "true");
    expect(within(dialog).getAllByTestId("navigator-transfer")).toHaveLength(1);
    expect(window.location.search).toContain("navigator_code=return-code");
    expect(screen.queryByRole("dialog", { name: "Import evidence" })).not.toBeInTheDocument();
  });

  it("keeps the authorised Navigator preview open after consumed return parameters are removed", async () => {
    vi.stubEnv("VITE_NAVIGATOR_IMPORT_ENABLED", "true");
    window.history.replaceState({}, "", "/?navigator_request=return-request&navigator_code=return-code");
    render(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    fireEvent.click(screen.getByRole("button", { name: "Simulate authorised preview" }));
    await waitFor(() => expect(window.location.search).toBe(""));
    expect(screen.getByTestId("navigator-transfer")).toBeVisible();
    expect(screen.getByTestId("navigator-transfer").closest("details")).toHaveAttribute("open");
    expect(screen.getByRole("tab", { name: "Import evidence" })).toHaveAttribute("aria-selected", "true");
  });

  it("does not process Navigator while the collection modal is closed or its import tab is hidden", () => {
    vi.stubEnv("VITE_NAVIGATOR_IMPORT_ENABLED", "true");
    render(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    expect(screen.queryByTestId("navigator-transfer")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Collect evidence" }));
    expect(screen.queryByTestId("navigator-transfer")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Import evidence" }));
    expect(screen.getByTestId("navigator-transfer")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Request measure" }));
    expect(screen.queryByTestId("navigator-transfer")).not.toBeInTheDocument();
  });
});
