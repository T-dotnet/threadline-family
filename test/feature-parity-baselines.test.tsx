import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MeasurementBaselineActions } from "../src/app/MeasurementBaselineActions";
import { beforeAppNavigation } from "../src/app/app-navigation";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

beforeEach(() => {
  hook = { user: { id: "baseline-clinician", role: "clinician", status: "approved" }, confirmMeasurementBaseline: vi.fn().mockResolvedValue(undefined) };
});

describe("Restored measurement baseline operations", () => {
  it("keeps historical reference confirmation attached to the imported record", async () => {
    render(<MeasurementBaselineActions patientId="baseline-child" source={{ measurementImportId: "saved-import" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark historical reference" }));
    expect(hook.confirmMeasurementBaseline).toHaveBeenCalledExactlyOnceWith("baseline-child", { measurementImportId: "saved-import" }, "historical_reference", "Confirmed historical reference");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Historical reference confirmed."));
    expect(screen.queryByRole("button", { name: "Establish treatment baseline" })).not.toBeInTheDocument();
  });

  it("retains the treatment baseline option for an imported measurement", async () => {
    render(<MeasurementBaselineActions patientId="baseline-child" source={{ measurementImportId: "saved-import" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Establish treatment baseline" }));
    expect(hook.confirmMeasurementBaseline).toHaveBeenCalledExactlyOnceWith("baseline-child", { measurementImportId: "saved-import" }, "treatment_baseline", "Clinician-confirmed treatment baseline");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Treatment baseline confirmed."));
  });

  it("offers only treatment baseline confirmation for a collected result", async () => {
    render(<MeasurementBaselineActions patientId="baseline-child" source={{ resultId: "saved-result" }} />);
    expect(screen.queryByRole("button", { name: "Mark historical reference" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Establish treatment baseline" }));
    expect(hook.confirmMeasurementBaseline).toHaveBeenCalledExactlyOnceWith("baseline-child", { resultId: "saved-result" }, "treatment_baseline", "Clinician-confirmed treatment baseline");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Treatment baseline confirmed."));
  });

  it.each(["family", "admin", null])("does not expose baseline decisions to %s accounts", (role) => {
    hook.user = role ? { id: "other-user", role, status: "active" } : null;
    render(<MeasurementBaselineActions patientId="baseline-child" source={{ measurementImportId: "saved-import" }} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(hook.confirmMeasurementBaseline).not.toHaveBeenCalled();
  });

  it("prevents duplicate or competing confirmations while the write is pending", async () => {
    let acknowledge!: () => void;
    hook.confirmMeasurementBaseline.mockImplementation(() => new Promise<void>((resolve) => { acknowledge = resolve; }));
    const onBusyChange = vi.fn();
    render(<MeasurementBaselineActions patientId="baseline-child" source={{ measurementImportId: "saved-import" }} onBusyChange={onBusyChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark historical reference" }));
    expect(screen.getByRole("button", { name: "Confirming historical reference..." })).toBeDisabled();
    const treatment = screen.getByRole("button", { name: "Establish treatment baseline" });
    expect(treatment).toBeDisabled();
    fireEvent.click(treatment);
    expect(hook.confirmMeasurementBaseline).toHaveBeenCalledOnce();
    expect(onBusyChange).toHaveBeenCalledWith(true);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    await act(async () => acknowledge());
    expect(screen.getByRole("status")).toHaveTextContent("Historical reference confirmed.");
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(true);
  });

  it("reports a rejected acknowledgement without claiming a save or swallowing the failure", async () => {
    hook.confirmMeasurementBaseline.mockRejectedValueOnce(new Error("The request could not be acknowledged."));
    render(<MeasurementBaselineActions patientId="baseline-child" source={{ measurementImportId: "saved-import" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark historical reference" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not confirm this baseline. Check the refreshed record before trying again. The request could not be acknowledged.");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark historical reference" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Establish treatment baseline" })).toBeEnabled();
  });

  it("does not carry a prior confirmation into a different patient or source", async () => {
    const view = render(<MeasurementBaselineActions patientId="baseline-child" source={{ measurementImportId: "first-import" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark historical reference" }));
    await screen.findByText("Historical reference confirmed.");
    view.rerender(<MeasurementBaselineActions patientId="another-child" source={{ measurementImportId: "second-import" }} />);
    expect(screen.queryByText("Historical reference confirmed.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Establish treatment baseline" }));
    await waitFor(() => expect(hook.confirmMeasurementBaseline).toHaveBeenLastCalledWith("another-child", { measurementImportId: "second-import" }, "treatment_baseline", "Clinician-confirmed treatment baseline"));
  });

  it("ignores a late success after the displayed source changes", async () => {
    let acknowledge!: () => void;
    hook.confirmMeasurementBaseline.mockImplementationOnce(() => new Promise<void>((resolve) => { acknowledge = resolve; }));
    const view = render(<MeasurementBaselineActions patientId="baseline-child" source={{ measurementImportId: "first-import" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark historical reference" }));
    view.rerender(<MeasurementBaselineActions patientId="baseline-child" source={{ measurementImportId: "second-import" }} />);
    await act(async () => acknowledge());
    expect(screen.queryByText("Historical reference confirmed.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark historical reference" })).toBeEnabled();
  });

  it("does not submit a source without exactly one record identifier", () => {
    const view = render(<MeasurementBaselineActions patientId="baseline-child" source={{}} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    view.rerender(<MeasurementBaselineActions patientId="baseline-child" source={{ resultId: "saved-result", measurementImportId: "saved-import" }} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(hook.confirmMeasurementBaseline).not.toHaveBeenCalled();
  });
});
