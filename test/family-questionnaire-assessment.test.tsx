import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyQuestionnairesView } from "../src/app/FamilyQuestionnairesView";
import { MeasurementPanel } from "../src/app/MeasurementPanel";
import { beforeAppNavigation } from "../src/app/app-navigation";
import { initialDemoState } from "../src/data/fixtures";
import { familyQuestionnaireProgress, requestAnswerProgress } from "../src/domain/family-questionnaire-progress";
import type { MeasurementRequest, MeasurementSession } from "../src/domain/model";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
vi.mock("../src/lib/supabase", () => ({ supabase: null }));

const patientId = "patient-priya";
const definition = {
  schemaVersion: "1.0", key: "assessment-ui-fixture", version: "1", displayName: "Synthetic family questionnaire",
  description: "A synthetic interface fixture", status: "test", rightsStatus: "private_demo_authorised", sourceCitation: "Local UI fixture",
  eligibleInformants: ["parent"], instructions: [], domains: [{ key: "fixture", label: "Fixture" }],
  items: ["first", "second"].map((key) => ({ key, prompt: `Synthetic assessment item ${key}`, responseType: "single_choice", required: true, domainKey: "fixture", options: [{ key: "zero", label: "Option zero", value: 0 }, { key: "one", label: "Option one", value: 1 }] })),
  scoring: { key: "fixture-none", version: "1", method: "none", decimals: 0 },
};

function request(id: string, additions: Partial<MeasurementRequest> = {}): MeasurementRequest {
  return { id, patientId, instrumentKey: definition.key, instrumentVersion: definition.version, instrumentDefinitionId: "definition-assessment-fixture",
    displayName: `Family form ${id}`, respondent: "parent", status: "issued", requestKind: "ad_hoc", planVersionId: null,
    dueDate: "2026-12-10", dueLabel: "Due 10 Dec", issuedAt: "2026-12-01T00:00:00Z", completedAt: null, ...additions };
}

function session(id: string, requestId: string, additions: Partial<MeasurementSession> = {}): MeasurementSession {
  return { id, patientId, requestId, instrumentKey: definition.key, instrumentVersion: definition.version, contributorId: hook.user.id,
    informant: "parent", status: "in_progress", context: {}, assistance: {}, savedAt: "2026-12-04T00:00:00Z", responses: [], ...additions } as MeasurementSession;
}

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  state.measurementRequests = [request("open")];
  state.measurementSessions = [];
  state.instrumentDefinitions = [{ id: "definition-assessment-fixture", key: definition.key, version: definition.version, displayName: definition.displayName, definition }] as any;
  hook = { state, user: { id: "assessment-family", role: "family" }, startMeasurementSession: vi.fn(), saveMeasurementResponse: vi.fn().mockResolvedValue(undefined), submitMeasurementSession: vi.fn().mockResolvedValue(undefined) };
});

afterEach(() => vi.restoreAllMocks());

describe("Assessment-style questionnaire progress", () => {
  it("counts only this child's issued and completed parent tasks", () => {
    hook.state.measurementRequests = [request("open"), request("done", { status: "completed" }), request("overdue", { status: "overdue" }),
      request("teacher", { respondent: "teacher", status: "completed" }), request("other-child", { patientId: "another-child", status: "completed" }),
      request("draft", { status: "draft" }), request("cancelled", { status: "cancelled" }), request("expired", { status: "expired" })];
    const progress = familyQuestionnaireProgress(hook.state, patientId, hook.user.id);
    expect(progress).toMatchObject({ total: 3, completed: 1, percent: 33 });
    render(<FamilyQuestionnairesView patientId={patientId} onOpenRequest={vi.fn()} onShowAll={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Preparation progress" })).toBeVisible();
    const progressbar = screen.getByRole("progressbar", { name: "Family questionnaires completed" });
    expect(progressbar).toHaveAttribute("aria-valuenow", "1");
    expect(progressbar).toHaveAttribute("aria-valuemax", "3");
    expect(progressbar).toHaveAttribute("aria-valuetext", "1 of 3 questionnaires completed");
    expect(screen.getByText("1 of 3 questionnaires completed. Answers save as you go. You can return later.")).toBeVisible();
    expect(screen.queryByText("Family form teacher")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Measurements over time" })).not.toBeInTheDocument();
    expect(screen.getByText("Questionnaire information and help").closest("details")).not.toHaveAttribute("open");
  });

  it("uses only this contributor's answers from the exact request and definition", () => {
    hook.state.measurementSessions = [session("other-parent", "open", { contributorId: "other-family", responses: [{ itemKey: "first", state: "answered", rawValue: 1 }, { itemKey: "second", state: "answered", rawValue: 1 }] as any }),
      session("another-request", "another", { responses: [{ itemKey: "second", state: "answered", rawValue: 1 }] as any }),
      session("own", "open", { responses: [{ itemKey: "first", state: "answered", rawValue: 0 }, { itemKey: "first", state: "answered", rawValue: 0 }, { itemKey: "unrelated", state: "answered", rawValue: 1 }, { itemKey: "second", state: "not_collected", rawValue: null }] as any })];
    expect(requestAnswerProgress(hook.state, hook.state.measurementRequests[0], hook.user.id)).toMatchObject({ answered: 1, total: 2, percent: 50 });
    hook.state.measurementRequests[0].instrumentDefinitionId = "unavailable-definition";
    expect(requestAnswerProgress(hook.state, hook.state.measurementRequests[0], hook.user.id)).toMatchObject({ total: null, percent: null });
    render(<FamilyQuestionnairesView patientId={patientId} onOpenRequest={vi.fn()} onShowAll={vi.fn()} />);
    expect(screen.queryByText(/\d+ of \d+ questions answered/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+ of \d+ total questions completed/)).not.toBeInTheDocument();
  });

  it("opens the first assignment and reveals the selected request's action when its accordion expands", () => {
    hook.state.measurementRequests.push(request("second"));
    const open = vi.fn();
    render(<FamilyQuestionnairesView patientId={patientId} onOpenRequest={open} onShowAll={vi.fn()} />);
    const queue = within(screen.getByRole("list", { name: "Your questionnaires" }));
    const firstRow = queue.getByRole("heading", { name: "Family form open" }).closest("li")!;
    expect(firstRow.querySelector("details")).toHaveAttribute("open");
    const row = queue.getByRole("heading", { name: "Family form second" }).closest("li")!;
    const details = row.querySelector("details")!;
    expect(details).not.toHaveAttribute("open");
    expect(queue.getByRole("button", { name: "Start Family form second, due 10 Dec 2026" })).not.toBeVisible();
    fireEvent.click(details.querySelector("summary")!);
    expect(details).toHaveAttribute("open");
    expect(open).not.toHaveBeenCalled();
    const action = within(row).getByRole("button", { name: "Start Family form second, due 10 Dec 2026" });
    expect(action).toBeVisible();
    fireEvent.click(action);
    expect(open).toHaveBeenCalledExactlyOnceWith("second");
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
  });

  it("treats an opened zero-response draft as not started, and resumes recorded responses", () => {
    hook.state.measurementSessions = [session("empty", "open")];
    const open = vi.fn();
    const view = render(<FamilyQuestionnairesView patientId={patientId} onOpenRequest={open} onShowAll={vi.fn()} />);
    expect(screen.getByText("Not started")).toBeVisible();
    expect(screen.getByRole("button", { name: "Start Family form open, due 10 Dec 2026" })).toBeVisible();
    hook.state.measurementSessions[0].responses = [{ itemKey: "first", state: "not_collected", rawValue: null }];
    view.rerender(<FamilyQuestionnairesView patientId={patientId} onOpenRequest={open} onShowAll={vi.fn()} />);
    expect(screen.getByText("In progress")).toBeVisible();
    expect(screen.getByRole("button", { name: "Continue Family form open, due 10 Dec 2026" })).toBeVisible();
  });

});

describe("Questionnaire save-boundary protection", () => {
  it("opens the exact request over the retained list and closes saved answers with Escape", async () => {
    hook.state.measurementRequests.push(request("second"));
    hook.state.measurementSessions = [session("first-session", "open"), session("selected-session", "second", { responses: [{ itemKey: "first", state: "answered", rawValue: 0 }] as any })];
    const showAll = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const page = render(<FamilyQuestionnairesView patientId={patientId} requestId="second" onOpenRequest={vi.fn()} onShowAll={showAll} />);
    const dialog = screen.getByRole("dialog", { name: "Family form second" });
    expect(within(page.container).getByRole("list", { name: "Your questionnaires" })).toBeInTheDocument();
    fireEvent.click(await within(dialog).findByRole("button", { name: "Option one" }));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Close questionnaire" })).toBeEnabled());
    expect(hook.saveMeasurementResponse).toHaveBeenCalledExactlyOnceWith("selected-session", "second", "answered", 1);
    expect(hook.startMeasurementSession).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(showAll).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("blocks the outer return and route departure during saving, then lets acknowledged submission leave", async () => {
    hook.state.measurementSessions = [session("own", "open", { responses: [{ itemKey: "first", state: "answered", rawValue: 0 }, { itemKey: "second", state: "answered", rawValue: 1 }] as any })];
    let complete!: () => void;
    hook.submitMeasurementSession.mockImplementation(() => new Promise<void>((resolve) => { complete = resolve; }));
    const departures: boolean[] = [];
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const showAll = vi.fn(() => { departures.push(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))); });
    render(<FamilyQuestionnairesView patientId={patientId} requestId="open" onOpenRequest={vi.fn()} onShowAll={showAll} />);
    expect(screen.getByRole("dialog", { name: "Family form open" })).toBeVisible();
    const date = await screen.findByLabelText("Observation date") as HTMLInputElement;
    const observedOn = date.value === "2026-12-03" ? "2026-12-02" : "2026-12-03";
    fireEvent.change(date, { target: { value: observedOn } });
    fireEvent.click(await screen.findByRole("button", { name: /^Submit$/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Close questionnaire" })).toBeDisabled());
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Close questionnaire" }));
    expect(showAll).not.toHaveBeenCalled();
    await act(async () => complete());
    await waitFor(() => expect(showAll).toHaveBeenCalledOnce());
    expect(departures).toEqual([true]);
    expect(confirm).not.toHaveBeenCalled();
    expect(hook.submitMeasurementSession).toHaveBeenCalledWith("own", observedOn);
  });

  it("keeps an unsent observation date when return, navigation or Save and close is declined", async () => {
    hook.state.measurementSessions = [session("own", "open", { responses: [{ itemKey: "first", state: "answered", rawValue: 0 }, { itemKey: "second", state: "answered", rawValue: 1 }] as any })];
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const departures: boolean[] = [];
    const showAll = vi.fn(() => departures.push(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))));
    render(<FamilyQuestionnairesView patientId={patientId} requestId="open" onOpenRequest={vi.fn()} onShowAll={showAll} />);
    const date = await screen.findByLabelText("Observation date") as HTMLInputElement;
    const changed = date.value === "2026-12-03" ? "2026-12-02" : "2026-12-03";
    fireEvent.change(date, { target: { value: changed } });
    fireEvent.click(screen.getByRole("button", { name: "Close questionnaire" }));
    expect(showAll).not.toHaveBeenCalled();
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Save and close" }));
    expect(screen.getByLabelText("Observation date")).toHaveValue(changed);
    expect(showAll).not.toHaveBeenCalled();
    expect(confirm).toHaveBeenCalledWith("Discard your unsaved observation date and leave this questionnaire?");
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Save and close" }));
    expect(showAll).toHaveBeenCalledOnce();
    expect(departures).toEqual([true]);
    expect(screen.queryByLabelText("Observation date")).not.toBeInTheDocument();
  });

  it("does not treat saved answers or a restored observation date as an unsaved change", async () => {
    hook.state.measurementSessions = [session("own", "open", { responses: [{ itemKey: "first", state: "answered", rawValue: 0 }, { itemKey: "second", state: "answered", rawValue: 1 }] as any })];
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<FamilyQuestionnairesView patientId={patientId} requestId="open" onOpenRequest={vi.fn()} onShowAll={vi.fn()} />);
    const date = await screen.findByLabelText("Observation date") as HTMLInputElement;
    const original = date.value;
    fireEvent.change(date, { target: { value: original === "2026-12-03" ? "2026-12-02" : "2026-12-03" } });
    fireEvent.change(date, { target: { value: original } });
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("keeps the failed response form mounted for recovery after pending navigation was blocked", async () => {
    hook.state.measurementSessions = [session("own", "open", { responses: [{ itemKey: "first", state: "answered", rawValue: 0 }] as any })];
    let reject!: (reason: unknown) => void;
    hook.saveMeasurementResponse.mockImplementation(() => new Promise((_, failure) => { reject = failure; }));
    const showAll = vi.fn();
    render(<FamilyQuestionnairesView patientId={patientId} requestId="open" onOpenRequest={vi.fn()} onShowAll={showAll} />);
    fireEvent.click(await screen.findByRole("button", { name: "Option one" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Close questionnaire" })).toBeDisabled());
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    await act(async () => reject(new Error("Synthetic save failed")));
    expect(await screen.findByRole("alert")).toHaveTextContent("Synthetic save failed");
    expect(screen.getByRole("button", { name: "Save and close" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Close questionnaire" })).toBeEnabled();
    expect(showAll).not.toHaveBeenCalled();
  });
});


describe("Questionnaire recovery", () => {
  it("retains a failed choice, makes save failure explicit and protects departure until retry succeeds", async () => {
    hook.state.measurementSessions = [session("own", "open", { responses: [{ itemKey: "first", state: "answered", rawValue: 0 }] as any })];
    hook.saveMeasurementResponse.mockRejectedValueOnce(new Error("Synthetic save failed"));
    hook.saveMeasurementResponse.mockImplementationOnce(async (_id: string, itemKey: string, state: string, rawValue: unknown) => {
      hook.state.measurementSessions[0].responses.push({ itemKey, state, rawValue });
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const close = vi.fn();
    render(<FamilyQuestionnairesView patientId={patientId} requestId="open" onOpenRequest={vi.fn()} onShowAll={close} />);
    fireEvent.click(await screen.findByRole("button", { name: "Option one" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Synthetic save failed");
    expect(screen.getByRole("button", { name: "Option one" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Answer not saved");
    expect(screen.queryByText(/^Saved /)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Close questionnaire" })).toBeEnabled());
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Close questionnaire" }));
    expect(close).not.toHaveBeenCalled();
    expect(confirm).toHaveBeenCalledWith("Your latest answer has not been saved. Leave this questionnaire and discard that answer?");
    fireEvent.click(screen.getByRole("button", { name: "Retry saving answer" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent(/^Saved /);
    await waitFor(() => expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(true));
    expect(hook.saveMeasurementResponse).toHaveBeenLastCalledWith("own", "second", "answered", 1);
  });

  it("explains incomplete submissions and takes the family to the first unanswered item", async () => {
    hook.state.measurementSessions = [session("own", "open", { responses: [{ itemKey: "first", state: "nil", rawValue: null }, { itemKey: "second", state: "answered", rawValue: 1 }] as any })];
    render(<FamilyQuestionnairesView patientId={patientId} requestId="open" onOpenRequest={vi.fn()} onShowAll={vi.fn()} />);
    expect(await screen.findByRole("button", { name: /^Submit$/ })).toBeDisabled();
    expect(screen.getByText(/Some questions do not have an answer yet/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Review unanswered questions" }));
    expect(screen.getByText("Item 1 of 2 · 1 answered")).toBeVisible();
    fireEvent.click(screen.getByText("Cannot provide an answer"));
    expect(screen.getByRole("button", { name: "No answer provided" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Does not apply" })).toBeVisible();
    expect(hook.submitMeasurementSession).not.toHaveBeenCalled();
  });
});


describe("Family result details", () => {
  it("keeps technical provenance available under details instead of the default result view", () => {
    hook.state.measurementResults = [{ id: "result-fixture", patientId, sessionId: "session-fixture", instrumentKey: definition.key, instrumentVersion: definition.version, informant: "parent", raterLabel: "Caregiver A", observedOn: "2026-12-01", sourceKind: "threadline", scoringKey: "technical_method_key", scoringVersion: "technical_method_version", values: { fixture: 1 } }];
    hook.state.measurementImports = [];
    hook.state.evidenceImports = [];
    render(<MeasurementPanel patientId={patientId} showPlan={false} sections="history" />);
    const provenance = screen.getByText("Derived using technical_method_key, version technical_method_version.");
    expect(provenance).not.toBeVisible();
    expect(screen.getByText(/These are recorded questionnaire results/)).toBeVisible();
    fireEvent.click(screen.getByText("Result details"));
    expect(provenance).toBeVisible();
    expect(screen.getByText("Record reference: result-fixture")).toBeVisible();
  });
});
