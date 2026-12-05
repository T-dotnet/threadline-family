import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CareRecordForm } from "../src/app/CareRecordForm";
import { CareParticipationForm } from "../src/app/CareParticipationForm";
import { GoalUpdate } from "../src/app/GoalExperience";
import { initialDemoState } from "../src/data/fixtures";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
const patientId = "patient-priya";
beforeEach(() => {
  hook = {
    state: structuredClone(initialDemoState), user: { id: "clinician", role: "clinician", status: "approved" },
    recordPhysicalHealth: vi.fn().mockResolvedValue(undefined), recordMedicationEvent: vi.fn().mockResolvedValue(undefined),
    recordTolerability: vi.fn().mockResolvedValue(undefined), recordSleepObservation: vi.fn().mockResolvedValue(undefined),
    recordChildContribution: vi.fn().mockResolvedValue(undefined), recordGoalProgress: vi.fn().mockResolvedValue(undefined),
  };
});

describe("Care form validation", () => {
  it("rejects an empty physical record and accepts a single valid measurement with its chosen date", async () => {
    render(<CareRecordForm patientId={patientId} kind="physical" />);
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter at least one physical measurement");
    expect(hook.recordPhysicalHealth).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Height (cm)"), { target: { value: "135.5" } });
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    await waitFor(() => expect(hook.recordPhysicalHealth).toHaveBeenCalledOnce());
    expect(hook.recordPhysicalHealth).toHaveBeenCalledWith(expect.objectContaining({ observedOn: "2026-12-01", heightCm: 135.5, weightKg: null, systolicBp: null, diastolicBp: null, heartRate: null }));
  });

  it("requires both blood-pressure values and rejects negative or fractional integer measurements", () => {
    render(<CareRecordForm patientId={patientId} kind="physical" />);
    const systolic = screen.getByLabelText("Systolic BP (mmHg)");
    const diastolic = screen.getByLabelText("Diastolic BP (mmHg)");
    fireEvent.change(systolic, { target: { value: "102" } });
    expect(diastolic).toBeRequired();
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    expect(hook.recordPhysicalHealth).not.toHaveBeenCalled();
    fireEvent.change(diastolic, { target: { value: "62.5" } });
    expect(diastolic).toBeInvalid();
    fireEvent.change(diastolic, { target: { value: "62" } });
    fireEvent.change(screen.getByLabelText("Heart rate (bpm)"), { target: { value: "-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    expect(hook.recordPhysicalHealth).not.toHaveBeenCalled();
  });

  it("blocks negative and zero medication doses and requires a unit when a dose is entered", async () => {
    render(<CareRecordForm patientId={patientId} kind="medication" />);
    fireEvent.change(screen.getByLabelText("Medication name"), { target: { value: "Synthetic medication example" } });
    fireEvent.change(screen.getByLabelText("Event"), { target: { value: "dose_changed" } });
    const dose = screen.getByLabelText("Dose");
    const unit = screen.getByLabelText("Unit");
    fireEvent.change(dose, { target: { value: "-5" } });
    expect(dose).toBeInvalid();
    expect(unit).toBeRequired();
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    expect(hook.recordMedicationEvent).not.toHaveBeenCalled();
    fireEvent.change(dose, { target: { value: "0" } });
    fireEvent.change(unit, { target: { value: "mg" } });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a dose greater than zero");
    expect(hook.recordMedicationEvent).not.toHaveBeenCalled();
    fireEvent.change(dose, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    await waitFor(() => expect(hook.recordMedicationEvent).toHaveBeenCalledOnce());
    expect(hook.recordMedicationEvent).toHaveBeenCalledWith(expect.objectContaining({ doseValue: 5, doseUnit: "mg" }));
  });

  it.each(["unknown", "not_collected", "not_applicable"])("records %s tolerability without requiring an invented answer", async (responseState) => {
    render(<CareRecordForm patientId={patientId} kind="tolerability" />);
    fireEvent.change(screen.getByLabelText("Observation"), { target: { value: "appetite" } });
    fireEvent.change(screen.getByLabelText("Response state"), { target: { value: responseState } });
    fireEvent.change(screen.getByLabelText("Informant"), { target: { value: "parent" } });
    expect(screen.getByLabelText("Reported symptom or observation")).not.toBeRequired();
    expect(screen.queryByRole("combobox", { name: "Severity when answered" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    await waitFor(() => expect(hook.recordTolerability).toHaveBeenCalledOnce());
    expect(hook.recordTolerability).toHaveBeenCalledWith(expect.objectContaining({ responseState, symptom: "", severity: "not_known", impact: "not_known" }));
  });

  it("preserves answered tolerability selections while switching response states", () => {
    render(<CareRecordForm patientId={patientId} kind="tolerability" />);
    fireEvent.change(screen.getByLabelText("Response state"), { target: { value: "answered" } });
    fireEvent.change(screen.getByLabelText("Severity when answered"), { target: { value: "mild" } });
    fireEvent.change(screen.getByLabelText("Reported impact"), { target: { value: "moderate" } });
    fireEvent.change(screen.getByLabelText("Response state"), { target: { value: "unknown" } });
    fireEvent.change(screen.getByLabelText("Response state"), { target: { value: "answered" } });
    expect(screen.getByLabelText("Severity when answered")).toHaveValue("mild");
    expect(screen.getByLabelText("Reported impact")).toHaveValue("moderate");
  });

  it.each(["declined", "not_observed", "not_sure", "not_applicable"])("saves %s sleep without timing or stale answer values", async (responseState) => {
    render(<CareParticipationForm patientId={patientId} kind="sleep" />);
    fireEvent.change(screen.getByLabelText("Observation date"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Response"), { target: { value: "answered" } });
    fireEvent.change(screen.getByLabelText("Time to settle"), { target: { value: "under_15_minutes" } });
    fireEvent.change(screen.getByLabelText("Response"), { target: { value: responseState } });
    fireEvent.change(screen.getByLabelText("Informant"), { target: { value: "parent" } });
    fireEvent.change(screen.getByLabelText("Baseline status"), { target: { value: "not_baseline" } });
    expect(screen.queryByRole("combobox", { name: "Time to settle" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save observation" }));
    await waitFor(() => expect(hook.recordSleepObservation).toHaveBeenCalledOnce());
    expect(hook.recordSleepObservation).toHaveBeenCalledWith(expect.objectContaining({ responseState, sleepLatencyBand: null, bedtime: null, wakeTime: null }));
  });

  it.each([0, 10])("accepts rating endpoint %s and blocks values outside the existing scale", async (rating) => {
    hook.state.childParticipationProfiles = [{ patientId, status: "enabled", assentStatus: "agreed", participationMode: "clinician_facilitated" }];
    render(<CareParticipationForm patientId={patientId} kind="child_contribution" />);
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "what_matters" } });
    expect(screen.getByRole("option", { name: "Choice (not available)" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Response type"), { target: { value: "rating" } });
    const response = screen.getByLabelText("Child's response");
    expect(response).toHaveAttribute("type", "number");
    expect(screen.getByText("Enter a rating from 0 to 10.")).toBeVisible();
    fireEvent.change(response, { target: { value: "11" } });
    expect(response).toBeInvalid();
    fireEvent.click(screen.getByRole("button", { name: "Save child contribution" }));
    expect(hook.recordChildContribution).not.toHaveBeenCalled();
    fireEvent.change(response, { target: { value: String(rating) } });
    fireEvent.click(screen.getByRole("button", { name: "Save child contribution" }));
    await waitFor(() => expect(hook.recordChildContribution).toHaveBeenCalledOnce());
    expect(hook.recordChildContribution).toHaveBeenCalledWith(expect.objectContaining({ responseKind: "rating", responseValue: { rating, scale: "0_to_10" } }));
  });

  it("uses the chosen observation date for a goal update", async () => {
    const goal = { ...hook.state.personalisedGoals[0], id: "dated-goal", measurementType: "numeric", unit: "mornings" };
    render(<GoalUpdate goal={goal} onDone={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Observation date"), { target: { value: "2026-11-30" } });
    fireEvent.change(screen.getByLabelText("Value (mornings)"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Save update" }));
    await waitFor(() => expect(hook.recordGoalProgress).toHaveBeenCalledOnce());
    expect(hook.recordGoalProgress).toHaveBeenCalledWith(expect.objectContaining({ goalId: "dated-goal", observedOn: "2026-11-30", value: { kind: "numeric", value: 3 } }));
  });
});
