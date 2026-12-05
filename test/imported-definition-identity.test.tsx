import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { OriginalMeasurementSubmission } from "../src/app/OriginalMeasurementSubmission";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
const patientId = "import-identity-fixture";
const matchingHash = "a".repeat(64);
const otherHash = "b".repeat(64);

beforeEach(() => {
  const state: any = structuredClone(initialDemoState);
  const definition = {
    key: "identity_fixture", version: "1", displayName: "Local catalog title",
    scoring: { key: "identity_scoring", version: "2", method: "domain_mean" },
    domains: [{ key: "attention", label: "Local attention domain" }, { key: "activity", label: "Local activity domain" }],
    items: [{ key: "a-zero", domainKey: "attention", prompt: "Local attention prompt" }, { key: "a-missing", domainKey: "attention", prompt: "Local missing prompt" }, { key: "b-recorded", domainKey: "activity", prompt: "Local activity prompt" }],
  };
  state.instrumentDefinitions = [{ id: "identity-definition", key: definition.key, version: definition.version, contentHash: matchingHash, definition }];
  state.measurementImports = [{ importId: "exact-import", patientId, instrumentKey: definition.key, instrumentVersion: definition.version, respondent: "parent", importedAt: "2026-12-01T00:00:00Z", definitionHash: matchingHash,
    originalImport: { instrument: { key: definition.key, version: definition.version, displayName: "Original source title", definitionHash: matchingHash }, measuredAt: "2026-11-19T00:00:00Z", sourceSystem: "Interface source", sourceRecordId: "source-record", sourceVersion: "3", informant: { role: "parent", sourceId: "source-parent", displayLabel: "Original source parent" },
      scoring: { methodologyKey: "identity_scoring", methodologyVersion: "2", values: { attention: 0, activity: 2 }, calculationProvenance: { definitionHash: matchingHash } }, sharingAuthorisation: { grantedByRole: "parent", reference: "source-authorisation" },
      responses: [{ itemKey: "a-zero", state: "answered", rawValue: 0 }, { itemKey: "a-missing", state: "nil", rawValue: null }, { itemKey: "b-recorded", state: "answered", rawValue: 2 }] } }];
  state.measurementResults = [{ id: "collected-result", sessionId: "collected-session", patientId, instrumentKey: definition.key, instrumentVersion: definition.version, informant: "parent", raterLabel: "Collected parent", observedOn: "2026-12-01", values: { attention: 0, activity: 2 }, scoringKey: "identity_scoring", scoringVersion: "2", calculationProvenance: {}, sourceKind: "collected" }];
  state.measurementSessions = [{ id: "collected-session", patientId, instrumentKey: definition.key, instrumentVersion: definition.version, responses: structuredClone(state.measurementImports[0].originalImport.responses) }];
  state.measurementBaselines = [];
  hook = { state, user: { id: "identity-clinician", role: "clinician" }, confirmMeasurementBaseline: vi.fn().mockResolvedValue(undefined) };
});

function imported() { return hook.state.measurementImports[0]; }
function removeRecordedHashes() {
  delete imported().definitionHash;
  delete imported().originalImport.instrument.definitionHash;
  delete imported().originalImport.scoring.calculationProvenance.definitionHash;
}
function showRawResponses() {
  const group = screen.getByRole("group", { name: "Responses responses" });
  fireEvent.click(within(group).getByText("Responses", { exact: true }));
  const responses = within(group).getByRole("list", { name: "Responses original responses" });
  expect(responses).toHaveTextContent("a-zero0");
  expect(responses).toHaveTextContent("a-missingNil");
  expect(responses).toHaveTextContent("b-recorded2");
  expect(screen.queryByText("Local attention prompt")).not.toBeInTheDocument();
  expect(screen.queryByText("Local missing prompt")).not.toBeInTheDocument();
  expect(screen.queryByText("Local activity prompt")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Original source title" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Local catalog title" })).not.toBeInTheDocument();
}

describe("Imported questionnaire definition identity", () => {
  it("retains the source title and raw source keys when the same key/version has a different hash", () => {
    imported().definitionHash = otherHash;
    imported().originalImport.instrument.definitionHash = otherHash;
    imported().originalImport.scoring.calculationProvenance.definitionHash = otherHash;
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" />);
    const scores = screen.getByRole("region", { name: "Recorded scores" });
    expect(scores).toHaveTextContent("attention0.00");
    expect(scores).toHaveTextContent("activity2.00");
    expect(scores).not.toHaveTextContent("Local attention domain");
    showRawResponses();
  });

  it("uses matching local prompts but still retains a different original source title", () => {
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" />);
    expect(screen.getByRole("heading", { name: "Original source title" })).toBeVisible();
    const group = screen.getByRole("group", { name: "Local attention domain responses" });
    fireEvent.click(within(group).getByText("Local attention domain", { exact: true }));
    expect(within(group).getByRole("list")).toHaveTextContent("Local attention prompt0");
    expect(within(group).getByRole("list")).toHaveTextContent("Local missing promptNil");
    expect(screen.getByRole("region", { name: "Recorded scores" })).toHaveTextContent("Local attention domain0.00");
    expect(screen.queryByText("a-zero", { exact: true })).not.toBeInTheDocument();
  });

  it("does not accept absent hashes as proof of imported definition identity", () => {
    removeRecordedHashes();
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" />);
    showRawResponses();
  });

  it.each(["key", "version"])("requires an explicit imported instrument %s before borrowing local wording", (field) => {
    delete imported().originalImport.instrument[field];
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" />);
    showRawResponses();
  });

  it.each(["source", "stored"])("rejects conflicting %s and stored hashes", (field) => {
    if (field === "source") imported().originalImport.instrument.definitionHash = otherHash;
    else imported().definitionHash = otherHash;
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" />);
    showRawResponses();
  });

  it.each(["methodologyKey", "methodologyVersion"])("requires matching scoring %s for imported mappings", (field) => {
    imported().originalImport.scoring[field] = "different-source-scoring";
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" />);
    showRawResponses();
  });

  it.each(["local hash absent", "malformed hash"])("keeps source keys when hash verification is unavailable: %s", (scenario) => {
    if (scenario === "local hash absent") delete hook.state.instrumentDefinitions[0].contentHash;
    else {
      hook.state.instrumentDefinitions[0].contentHash = "not-a-sha256-hash";
      imported().definitionHash = "not-a-sha256-hash";
      imported().originalImport.instrument.definitionHash = "not-a-sha256-hash";
      imported().originalImport.scoring.calculationProvenance.definitionHash = "not-a-sha256-hash";
    }
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" />);
    showRawResponses();
  });

  it("accepts a verified stored hash when the source snapshot omits its duplicate hash", () => {
    delete imported().originalImport.instrument.definitionHash;
    delete imported().originalImport.scoring.calculationProvenance.definitionHash;
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" domainKey="attention" />);
    expect(screen.getByRole("heading", { name: "Local attention domain" })).toBeVisible();
    expect(screen.getByRole("list", { name: "Local attention domain original responses" })).toHaveTextContent("Local attention prompt0");
  });

  it("preserves focused zero/missing responses and explicit full-source navigation for a verified import", () => {
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" domainKey="attention" />);
    expect(screen.getByRole("region", { name: "Recorded scores" })).toHaveTextContent("Local attention domain0.00");
    expect(screen.getByRole("list", { name: "Local attention domain original responses" })).toHaveTextContent("Local missing promptNil");
    expect(screen.queryByText("Local activity prompt")).not.toBeInTheDocument();
    expect(screen.getByText("Original source title", { exact: true })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "View full submission" }));
    expect(screen.getByRole("heading", { name: "Original source title" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Local activity domain responses" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to Local attention domain" }));
    expect(screen.getByRole("heading", { name: "Local attention domain" })).toBeVisible();
  });

  it("does not map an unverified focused import, including after switching to full submission", () => {
    removeRecordedHashes();
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" domainKey="attention" />);
    expect(screen.getByRole("heading", { name: "attention" })).toBeVisible();
    expect(screen.getByText(/verified response mapping is not available/)).toBeVisible();
    expect(screen.getByRole("region", { name: "Recorded scores" })).toHaveTextContent("attention0.00");
    expect(screen.queryByText("Local attention prompt")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View full submission" }));
    showRawResponses();
  });

  it("preserves exact imported provenance, authorisation and baseline busy/source binding", async () => {
    removeRecordedHashes();
    let acknowledge!: () => void;
    hook.confirmMeasurementBaseline.mockImplementation(() => new Promise<void>((resolve) => { acknowledge = resolve; }));
    const onBusyChange = vi.fn();
    render(<OriginalMeasurementSubmission patientId={patientId} importId="exact-import" onBusyChange={onBusyChange} />);
    expect(screen.getByText("19 Nov 2026")).toBeVisible();
    expect(screen.getByText("Original source parent")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /^Source and scoring details for/ }));
    for (const value of ["source-record", "source-authorisation", "Interface source", "exact-import", "1 Dec 2026"]) expect(screen.getByText(value, { exact: true })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Establish treatment baseline" }));
    expect(hook.confirmMeasurementBaseline).toHaveBeenCalledExactlyOnceWith(patientId, { measurementImportId: "exact-import" }, "treatment_baseline", "Clinician-confirmed treatment baseline");
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: "Confirming treatment baseline..." })).toBeDisabled();
    await act(async () => acknowledge());
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });

  it("preserves collected full and domain-focused reading without imposing imported identity requirements", () => {
    const view = render(<OriginalMeasurementSubmission patientId={patientId} resultId="collected-result" />);
    expect(screen.getByRole("heading", { name: "Local catalog title" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Local attention domain responses" })).toBeInTheDocument();
    view.rerender(<OriginalMeasurementSubmission patientId={patientId} resultId="collected-result" domainKey="attention" />);
    expect(screen.getByRole("heading", { name: "Local attention domain" })).toBeVisible();
    expect(screen.getByRole("list", { name: "Local attention domain original responses" })).toHaveTextContent("Local attention prompt0");
    expect(screen.getByRole("list", { name: "Local attention domain original responses" })).toHaveTextContent("Local missing promptNil");
  });
});
