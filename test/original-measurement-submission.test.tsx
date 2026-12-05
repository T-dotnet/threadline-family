import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { OriginalMeasurementSubmission } from "../src/app/OriginalMeasurementSubmission";
import { MeasurementPanel } from "../src/app/MeasurementPanel";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
const patientId = "submission-interface-patient";

beforeEach(() => {
  const state: any = structuredClone(initialDemoState);
  const definition = { key: "submission_fixture", version: "1", displayName: "Interface questionnaire", scoring: { key: "interface_scoring", version: "2", method: "domain_mean" }, domains: [{ key: "attention", label: "Attention" }, { key: "activity", label: "Activity" }],
    items: [{ key: "a1", domainKey: "attention", prompt: "Recorded interface prompt A" }, { key: "a2", domainKey: "attention", prompt: "Recorded interface prompt B" }, { key: "b1", domainKey: "activity", prompt: "Recorded interface prompt C" }, { key: "unrecorded", domainKey: "activity", prompt: "An unrecorded interface item" }] };
  state.instrumentDefinitions = [{ key: definition.key, version: "1", definition }];
  state.measurementResults = [{ id: "own-result", patientId, sessionId: "own-session", instrumentKey: definition.key, instrumentVersion: "1", informant: "parent", raterLabel: "Caregiver interface fixture", observedOn: "2026-12-01", values: { attention: 0, activity: 1 }, scoringKey: "interface_scoring", scoringVersion: "2", sourceKind: "collected" },
    { id: "another-result", patientId: "another-patient", sessionId: "other-session", instrumentKey: definition.key, instrumentVersion: "1", informant: "teacher", observedOn: "2026-12-02", values: { attention: 99 }, sourceKind: "collected" }];
  state.measurementSessions = [{ id: "own-session", patientId, responses: [{ itemKey: "a1", state: "answered", rawValue: 0 }, { itemKey: "a2", state: "not_collected", rawValue: null }, { itemKey: "b1", state: "answered", rawValue: 2 }] }];
  state.measurementImports = [{ importId: "own-import", patientId, instrumentKey: "external_fixture", instrumentVersion: "3", respondent: "teacher", importedAt: "2026-12-01T00:00:00Z", originalImport: { instrument: { displayName: "Imported interface questionnaire" }, measuredAt: "2026-10-02T00:00:00Z", informant: { displayLabel: "Teacher source fixture" }, sourceSystem: "Interface source", sourceRecordId: "external-record", sourceVersion: "4", scoring: { methodologyKey: "external_method", methodologyVersion: "7", values: { external_domain: 0 } }, sharingAuthorisation: { grantedByRole: "parent", reference: "authorisation-fixture" }, responses: [{ itemKey: "external-item", state: "nil", rawValue: null }] } }];
  state.measurementBaselines = [];
  hook = { state, user: { id: "interface-clinician", role: "clinician", status: "approved" }, confirmMeasurementBaseline: vi.fn().mockResolvedValue(undefined) };
});

describe("Original submission reading view", () => {
  it("opens the selected domain directly without another domain's score or responses", () => {
    render(<OriginalMeasurementSubmission patientId={patientId} resultId="own-result" domainKey="activity" />);
    expect(screen.getByRole("article", { name: "Activity submission" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Activity" })).toBeVisible();
    const scores = screen.getByRole("region", { name: "Recorded scores" });
    expect(scores).toHaveTextContent("Activity1.00");
    expect(scores).not.toHaveTextContent("Attention");
    expect(screen.getByRole("group", { name: "Activity responses" })).toBeVisible();
    expect(screen.getByText("Recorded interface prompt C")).toBeVisible();
    expect(screen.queryByText("Recorded interface prompt A")).not.toBeInTheDocument();
    expect(screen.queryByText("Recorded interface prompt B")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Attention responses" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View full submission" })).toBeVisible();
  });

  it("preserves focused zero and missing states while allowing an explicit full-source view and return", () => {
    render(<OriginalMeasurementSubmission patientId={patientId} resultId="own-result" domainKey="attention" />);
    expect(screen.getByRole("region", { name: "Recorded scores" })).toHaveTextContent("Attention0.00");
    expect(screen.getByRole("list", { name: "Attention original responses" })).toHaveTextContent("Recorded interface prompt BNot Collected");
    fireEvent.click(screen.getByRole("button", { name: "View full submission" }));
    const fullScores = screen.getByRole("region", { name: "Recorded scores" });
    expect(fullScores).toHaveTextContent("Attention0.00");
    expect(fullScores).toHaveTextContent("Activity1.00");
    expect(screen.getByRole("group", { name: "Activity responses" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Interface questionnaire" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Back to Attention" }));
    expect(screen.queryByRole("group", { name: "Activity responses" })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Attention responses" })).toBeVisible();
    expect(screen.getByRole("button", { name: "View full submission" })).toBeVisible();
  });

  it("does not infer a response-domain mapping for a derived score key", () => {
    hook.state.measurementResults[0].values.activity_t = 55;
    render(<OriginalMeasurementSubmission patientId={patientId} resultId="own-result" domainKey="activity_t" />);
    const scores = screen.getByRole("region", { name: "Recorded scores" });
    expect(scores).toHaveTextContent("55.00");
    expect(scores).not.toHaveTextContent("1.00");
    expect(screen.getByText(/verified response mapping is not available for this recorded score/)).toBeVisible();
    expect(screen.queryByText("Recorded interface prompt C")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Activity responses" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View full submission" }));
    expect(screen.getByRole("group", { name: "Activity responses" })).toBeInTheDocument();
  });

  it("does not substitute another score when the selected domain has no recorded value", () => {
    render(<OriginalMeasurementSubmission patientId={patientId} resultId="own-result" domainKey="absent_domain" />);
    expect(screen.getByRole("region", { name: "Recorded scores" })).toHaveTextContent("No numeric score was recorded for this domain.");
    expect(screen.queryByText("0.00")).not.toBeInTheDocument();
    expect(screen.queryByText("1.00")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View full submission" })).toBeVisible();
  });

  it("focuses an imported score without inventing its unavailable response mapping", () => {
    render(<OriginalMeasurementSubmission patientId={patientId} importId="own-import" domainKey="external_domain" />);
    expect(screen.getByRole("region", { name: "Recorded scores" })).toHaveTextContent("0.00");
    expect(screen.getByText(/verified response mapping is not available for this recorded score/)).toBeVisible();
    expect(screen.queryByText("external-item")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View full submission" }));
    const responses = screen.getByRole("group", { name: "Responses responses" });
    fireEvent.click(within(responses).getByText("Responses", { exact: true }));
    expect(within(responses).getByText("external-item")).toBeVisible();
    expect(within(responses).getByText("Nil")).toBeVisible();
  });

  it("resets the full-source state when a different domain or record is selected", () => {
    const view = render(<OriginalMeasurementSubmission patientId={patientId} resultId="own-result" domainKey="activity" />);
    fireEvent.click(screen.getByRole("button", { name: "View full submission" }));
    view.rerender(<OriginalMeasurementSubmission patientId={patientId} resultId="own-result" domainKey="attention" />);
    expect(screen.getByRole("article", { name: "Attention submission" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Activity responses" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View full submission" })).toBeVisible();
    view.rerender(<OriginalMeasurementSubmission patientId={patientId} resultId="another-result" domainKey="activity" />);
    expect(screen.getByRole("heading", { name: "This submission is no longer available." })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Recorded scores" })).not.toBeInTheDocument();
  });

  it("threads the selected domain through MeasurementPanel's submission presentation", () => {
    render(<MeasurementPanel patientId={patientId} sections="history" presentation="submission" resultId="own-result" domainKey="activity" showPlan={false} />);
    expect(screen.getByRole("article", { name: "Activity submission" })).toBeVisible();
    expect(screen.getByText("Recorded interface prompt C")).toBeVisible();
    expect(screen.queryByText("Recorded interface prompt A")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Measurement history" })).not.toBeInTheDocument();
  });

  it("keeps the exact collected record compact and retains zero scores", () => {
    render(<OriginalMeasurementSubmission patientId={patientId} resultId="own-result" />);
    expect(screen.getByRole("heading", { name: "Interface questionnaire" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Measurement history" })).not.toBeInTheDocument();
    expect(screen.getByText("1 Dec 2026")).toBeVisible();
    expect(screen.getByText("Caregiver interface fixture")).toBeVisible();
    const scores = screen.getByRole("region", { name: "Recorded scores" });
    expect(scores).toHaveTextContent("Attention0.00");
    expect(scores).toHaveTextContent("Activity1.00");
    expect(screen.queryByText("99.00")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Source and scoring details for/ })).toHaveAttribute("aria-expanded", "false");
  });

  it("groups only recorded responses and keeps missing responses separate from zero", () => {
    render(<OriginalMeasurementSubmission patientId={patientId} resultId="own-result" />);
    expect(screen.getByText("3 responses · 1 not answered")).toBeVisible();
    const group = screen.getByRole("group", { name: "Attention responses" });
    expect(group).not.toHaveAttribute("open");
    fireEvent.click(within(group).getByText("Attention", { exact: true }));
    const responses = within(group).getByRole("list", { name: "Attention original responses" });
    expect(within(responses).getAllByRole("listitem")).toHaveLength(2);
    expect(responses).toHaveTextContent("Recorded interface prompt A0");
    expect(responses).toHaveTextContent("Recorded interface prompt BNot Collected");
    expect(screen.queryByText("An unrecorded interface item")).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Activity responses" })).not.toHaveAttribute("open");
  });

  it("retains imported observation date, source identity, authorisation and scoring", () => {
    render(<OriginalMeasurementSubmission patientId={patientId} importId="own-import" />);
    expect(screen.getByRole("heading", { name: "Imported interface questionnaire" })).toBeVisible();
    expect(screen.getByText("2 Oct 2026")).toBeVisible();
    expect(screen.getByText("Teacher source fixture")).toBeVisible();
    expect(screen.getByRole("region", { name: "Recorded scores" })).toHaveTextContent("0.00");
    fireEvent.click(screen.getByRole("button", { name: /^Source and scoring details for/ }));
    for (const value of ["1 Dec 2026", "Interface source", "external-record", "authorisation-fixture", "own-import", "External Method"]) expect(screen.getByText(value, { exact: true })).toBeVisible();
    expect(screen.getByRole("button", { name: "Mark historical reference" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Establish treatment baseline" })).toBeVisible();
    expect(screen.queryByText("Caregiver interface fixture")).not.toBeInTheDocument();
  });

  it.each([{ resultId: "another-result" }, { resultId: "missing-result" }, { importId: "missing-import" }, { resultId: "own-result", importId: "own-import" }])("never falls back to a different record for %j", (source) => {
    render(<OriginalMeasurementSubmission patientId={patientId} {...source} />);
    expect(screen.getByRole("heading", { name: "This submission is no longer available." })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Recorded scores" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Establish treatment baseline" })).not.toBeInTheDocument();
  });

  it("binds baseline confirmation and pending protection to the exact displayed source", async () => {
    let acknowledge!: () => void;
    hook.confirmMeasurementBaseline.mockImplementation(() => new Promise<void>((resolve) => { acknowledge = resolve; }));
    const onBusyChange = vi.fn();
    render(<OriginalMeasurementSubmission patientId={patientId} resultId="own-result" onBusyChange={onBusyChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Establish treatment baseline" }));
    expect(hook.confirmMeasurementBaseline).toHaveBeenCalledExactlyOnceWith(patientId, { resultId: "own-result" }, "treatment_baseline", "Clinician-confirmed treatment baseline");
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: "Confirming treatment baseline..." })).toBeDisabled();
    await act(async () => acknowledge());
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("status")).toHaveTextContent("Treatment baseline confirmed.");
  });
});
