import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { ThreadlinePatientWorkspace } from "../src/app/ThreadlinePatientWorkspace";
import { localDateAfterDays } from "../src/domain/calendar-date";

let hook: any;
const patientId = "measure-modal-child";
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

beforeEach(() => {
  const state: any = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId }];
  state.measurementPlans = [{ id: "modal-plan", patientId, name: "Monitoring plan", status: "active", currentVersion: 1 }];
  state.instrumentDefinitions = [
    { id: "active-measure", displayName: "Synthetic interface measure", isActive: true, definition: { eligibleInformants: ["parent", "teacher"] } },
    { id: "teacher-measure", displayName: "Synthetic teacher-only measure", isActive: true, definition: { eligibleInformants: ["teacher"] } },
    { id: "inactive-measure", displayName: "Inactive interface measure", isActive: false, definition: { eligibleInformants: ["parent"] } },
  ];
  hook = { state, user: { id: "modal-clinician", role: "clinician" }, store: { patientForUser: () => state.patients[0] }, configureMeasurementPlanItem: vi.fn().mockResolvedValue(undefined), issueMeasurementRequest: vi.fn().mockResolvedValue("synthetic-request"), importEvidencePackage: vi.fn().mockResolvedValue(undefined), importMeasurement: vi.fn().mockResolvedValue(undefined) };
});

function open(section: "results" | "requests" = "requests") {
  const { container } = render(<ThreadlinePatientWorkspace patientId={patientId} initialPanel="evidence" onBack={vi.fn()} />);
  if (section === "requests") {
    fireEvent.click(screen.getByRole("button", { name: /evidence collections?/i }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Questionnaires" })).getByRole("button", { name: "Close dialog" }));
  }
  const trigger = screen.getByRole("button", { name: "Collect evidence" });
  const header = container.querySelector<HTMLElement>('[data-ui="page-header"]')!;
  expect(within(header).getByRole("button", { name: "Collect evidence" })).toBe(trigger);
  expect(screen.getAllByRole("button", { name: "Collect evidence" })).toHaveLength(1);
  expect(screen.getByRole("region", { name: "Patient evidence" })).not.toContainElement(trigger);
  trigger.focus(); fireEvent.click(trigger);
  return { trigger, dialog: screen.getByRole("dialog", { name: "Collect evidence" }) };
}

describe("Client header collect-evidence modal", () => {
  it("switches collection methods with the keyboard and retains unfinished request selections", () => {
    const { dialog } = open();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Request type" }), { target: { value: "ad_hoc" } });
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Person reporting" }), { target: { value: "teacher" } });
    const requestTab = within(dialog).getByRole("tab", { name: "Request measure" });
    requestTab.focus(); fireEvent.keyDown(requestTab, { key: "ArrowRight" });
    const importTab = within(dialog).getByRole("tab", { name: "Import evidence" });
    expect(importTab).toHaveAttribute("aria-selected", "true");
    expect(importTab).toHaveFocus();
    expect(within(dialog).getByRole("tabpanel", { name: "Import evidence" })).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Preview package" }));
    expect(within(dialog).getByRole("heading", { name: "Synthetic Navigator Evidence Package" })).toHaveFocus();
    expect(within(dialog).getByText("Threadline Navigator (synthetic)")).toBeVisible();
    expect(within(dialog).getByText("26 Nov 2026")).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Back to import sources" }));
    expect(within(dialog).getByRole("button", { name: "Preview package" })).toHaveFocus();
    fireEvent.click(requestTab);
    expect(within(dialog).getByRole("combobox", { name: "Request type" })).toHaveValue("ad_hoc");
    expect(within(dialog).getByRole("combobox", { name: "Person reporting" })).toHaveValue("teacher");
    expect(hook.importEvidencePackage).not.toHaveBeenCalled();
    expect(hook.importMeasurement).not.toHaveBeenCalled();
    expect(hook.issueMeasurementRequest).not.toHaveBeenCalled();
  });

  it.each([
    ["Preview package", "importEvidencePackage", "Evidence Package imported"],
    ["Preview measurement", "importMeasurement", "Historical measurement imported"],
  ])("previews %s and imports into the selected client only after authorisation", async (source, method, success) => {
    const { trigger, dialog } = open();
    fireEvent.click(within(dialog).getByRole("tab", { name: "Import evidence" }));
    fireEvent.click(within(dialog).getByRole("button", { name: source }));
    expect(hook[method]).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Authorise import" }));
    await waitFor(() => expect(within(dialog).getByRole("status")).toHaveTextContent(success));
    expect(hook[method]).toHaveBeenCalledExactlyOnceWith(patientId, expect.objectContaining({ subject: { externalId: patientId, namespace: "threadline.monitor.synthetic" } }));
    await waitFor(() => expect(within(dialog).getByRole("status")).toHaveFocus());
    expect(hook.issueMeasurementRequest).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("locks a pending import, prevents duplicate submission and retains a failed preview for retry", async () => {
    let reject!: (reason: Error) => void;
    hook.importMeasurement.mockImplementationOnce(() => new Promise((_resolve, rejectImport) => { reject = rejectImport; }));
    const { dialog } = open();
    fireEvent.click(within(dialog).getByRole("tab", { name: "Import evidence" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Preview measurement" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Authorise import" }));
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByRole("tab", { name: "Request measure" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeDisabled();
    const pending = within(dialog).getByRole("button", { name: "Importing..." });
    expect(pending).toBeDisabled(); fireEvent.click(pending);
    expect(hook.importMeasurement).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Collect evidence" })).toBeVisible();
    await act(async () => reject(new Error("Synthetic import unavailable")));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Synthetic import unavailable");
    expect(within(dialog).getByRole("heading", { name: "Synthetic snap5.org ecosystem measurement" })).toBeVisible();
    expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Authorise import" }));
    await waitFor(() => expect(within(dialog).getByRole("status")).toHaveTextContent("Historical measurement imported"));
    expect(hook.importMeasurement).toHaveBeenCalledTimes(2);
  });

  it("keeps imports available when no measure definitions are active", () => {
    hook.state.instrumentDefinitions = [];
    const { dialog } = open();
    fireEvent.click(within(dialog).getByRole("tab", { name: "Import evidence" }));
    expect(within(dialog).getByRole("button", { name: "Preview package" })).toBeEnabled();
    expect(within(dialog).getByRole("button", { name: "Preview measurement" })).toBeEnabled();
  });
  it("keeps the three header actions available across every client section", () => {
    const { container } = render(<ThreadlinePatientWorkspace patientId={patientId} initialPanel="evidence" onBack={vi.fn()} />);
    const header = container.querySelector<HTMLElement>('[data-ui="page-header"]')!;
    for (const section of ["Overview", "Story", "Care", "Evidence", "Reviews", "Sharing"]) {
      const destination = within(header).getByRole("link", { name: section });
      fireEvent.click(destination);
      expect(destination).toHaveAttribute("aria-current", "page");
      expect(within(header).getByRole("button", { name: "Add care record" })).toBeEnabled();
      expect(within(header).getByRole("button", { name: "Care setup" })).toBeEnabled();
      const trigger = within(header).getByRole("button", { name: "Collect evidence" });
      trigger.focus();
      fireEvent.click(trigger);
      const dialog = screen.getByRole("dialog", { name: "Collect evidence" });
      expect(within(dialog).getByRole("combobox", { name: "Request type" })).toHaveFocus();
      fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
      expect(trigger).toHaveFocus();
    }
    expect(hook.configureMeasurementPlanItem).not.toHaveBeenCalled();
    expect(hook.issueMeasurementRequest).not.toHaveBeenCalled();
  });

  it("keeps the header request action restricted to clinicians", () => {
    hook.user.role = "family";
    render(<ThreadlinePatientWorkspace patientId={patientId} initialPanel="evidence" onBack={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Collect evidence" })).not.toBeInTheDocument();
  });
  it.each(["results", "requests"] as const)("opens from the Evidence header after visiting %s, with governed choices and no writes", (section) => {
    const { trigger, dialog } = open(section);
    expect(within(dialog).getByRole("combobox", { name: "Request type" })).toHaveFocus();
    expect(within(dialog).getByRole("combobox", { name: "Frequency" })).toHaveValue("monthly");
    expect(within(dialog).queryByRole("option", { name: "Inactive interface measure" })).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Measure" }), { target: { value: "teacher-measure" } });
    const informant = within(dialog).getByRole("combobox", { name: "Person reporting" });
    expect(informant).toHaveValue("teacher");
    expect(within(informant).getAllByRole("option")).toHaveLength(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(informant).toHaveValue("teacher");
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(hook.configureMeasurementPlanItem).not.toHaveBeenCalled();
    expect(hook.issueMeasurementRequest).not.toHaveBeenCalled();
  });

  it.each([
    ["Add to recurring plan", "plan"], ["Issue once", "ad_hoc"], ["Issue for review", "review"],
  ])("confirms %s with the chosen measure and informant", async (button, kind) => {
    const { trigger, dialog } = open();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Person reporting" }), { target: { value: "teacher" } });
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Request type" }), { target: { value: kind } });
    if (kind === "plan") fireEvent.change(within(dialog).getByRole("combobox", { name: "Frequency" }), { target: { value: "quarterly" } });
    else fireEvent.change(within(dialog).getByLabelText("Due date"), { target: { value: localDateAfterDays(14) } });
    fireEvent.click(within(dialog).getByRole("button", { name: button }));
    await waitFor(() => expect(within(dialog).getByRole("status")).toBeVisible());
    if (kind === "plan") {
      expect(hook.configureMeasurementPlanItem).toHaveBeenCalledExactlyOnceWith("modal-plan", "active-measure", "teacher", "quarterly");
      expect(hook.issueMeasurementRequest).not.toHaveBeenCalled();
    } else {
      expect(hook.issueMeasurementRequest).toHaveBeenCalledExactlyOnceWith({ patientId, definitionId: "active-measure", informant: "teacher", dueDate: localDateAfterDays(14), requestKind: kind });
      expect(hook.configureMeasurementPlanItem).not.toHaveBeenCalled();
    }
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("locks a pending request and retains failed selections for retry", async () => {
    let reject!: (reason: Error) => void;
    hook.issueMeasurementRequest = vi.fn().mockImplementation(() => new Promise((_resolve, rejectRequest) => { reject = rejectRequest; }));
    const { dialog } = open();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Request type" }), { target: { value: "ad_hoc" } });
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Person reporting" }), { target: { value: "teacher" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Issue once" }));
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByRole("button", { name: "Close dialog" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Saving..." })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(within(dialog).queryByText("Discard your unsaved changes?")).not.toBeInTheDocument();
    await act(async () => reject(new Error("Synthetic service unavailable")));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Synthetic service unavailable");
    expect(within(dialog).getByRole("combobox", { name: "Person reporting" })).toHaveValue("teacher");
    expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close dialog" }));
    expect(within(dialog).getByRole("heading", { name: "Discard your unsaved changes?" })).toBeVisible();
  });

  it("allows one-off requests without a plan and does not offer inactive definitions", () => {
    hook.state.measurementPlans = [];
    const { dialog } = open();
    expect(within(dialog).getByRole("option", { name: "Recurring plan" })).toBeDisabled();
    expect(within(dialog).queryByRole("combobox", { name: "Frequency" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Issue once" })).toBeEnabled();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Request type" }), { target: { value: "review" } });
    expect(within(dialog).getByRole("button", { name: "Issue for review" })).toBeEnabled();
  });

  it("shows the chosen deadline only for one-off or review requests and blocks an empty date", () => {
    const { dialog } = open();
    expect(within(dialog).queryByLabelText("Due date")).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Request type" }), { target: { value: "ad_hoc" } });
    expect(within(dialog).queryByRole("combobox", { name: "Frequency" })).not.toBeInTheDocument();
    const due = within(dialog).getByLabelText("Due date");
    expect(due).toHaveValue(localDateAfterDays(7));
    expect(due).toBeRequired();
    fireEvent.change(due, { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Issue once" }));
    expect(due).toBeInvalid();
    expect(hook.issueMeasurementRequest).not.toHaveBeenCalled();
  });

  it("submits the native date input value rather than a stale default", async () => {
    const { dialog } = open();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Request type" }), { target: { value: "ad_hoc" } });
    fireEvent.input(within(dialog).getByLabelText("Due date"), { target: { value: localDateAfterDays(21) } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Issue once" }));
    await waitFor(() => expect(hook.issueMeasurementRequest).toHaveBeenCalledOnce());
    expect(hook.issueMeasurementRequest).toHaveBeenCalledWith(expect.objectContaining({ dueDate: localDateAfterDays(21) }));
  });

  it("shows a useful empty state when no governed definitions are active", () => {
    hook.state.instrumentDefinitions.forEach((item: any) => { item.isActive = false; });
    const { dialog } = open();
    expect(within(dialog).getByRole("status")).toHaveTextContent("No active measure definitions are available.");
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
    expect(hook.issueMeasurementRequest).not.toHaveBeenCalled();
  });
});
