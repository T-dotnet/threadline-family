import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RequestMeasureAction } from "../src/app/RequestMeasureAction";
import { beforeAppNavigation } from "../src/app/app-navigation";
import { initialDemoState } from "../src/data/fixtures";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(), refresh: vi.fn(), fetch: vi.fn(), configured: true,
  demo: {} as any,
}));
vi.mock("../src/app/use-demo", () => ({ useDemo: () => ({ ...mocks.demo, refresh: mocks.refresh }) }));
vi.mock("../src/lib/supabase", () => ({ get supabase() { return mocks.configured ? { auth: { getSession: mocks.getSession } } : null; } }));

const patientId = "00000000-0000-4000-8000-000000000001";
const otherPatientId = "00000000-0000-4000-8000-000000000099";
const callback = `/?keep=yes&navigator_request=synthetic-request&navigator_code=synthetic-authorisation#/clients/${patientId}/evidence`;
const request = { requestId: "synthetic-request", expiresAt: "2026-12-04T00:00:00Z", familyAuthorisationUrl: "https://navigator.example.test/monitor-transfer?request=synthetic-request" };
const preview = {
  attemptId: "synthetic-attempt",
  match: { status: "name_confirmation_required", reason: "first_name_mismatch" },
  package: { sourceVersion: "synthetic-v1", items: [], seal: { sealedAt: "2026-12-01T00:00:00Z" } },
  pdf: { filename: "synthetic-report.pdf", size: 1024, sha256: "a".repeat(64) },
  alreadyImported: null,
};
function response(body: unknown, ok = true) { return { ok, json: async () => body } as Response; }
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function showTransfer() {
  const details = screen.getByText("Transfer from Navigator").closest("details")!;
  if (!details.open) fireEvent.click(within(details).getByText("Transfer from Navigator"));
  return details;
}
function openImports() {
  fireEvent.click(screen.getByRole("button", { name: "Collect evidence" }));
  fireEvent.click(screen.getByRole("tab", { name: "Import evidence" }));
  showTransfer();
}
async function openAuthorisedPreview(strict = false) {
  window.history.replaceState({ threadlineNavigationIndex: 3 }, "", callback);
  mocks.fetch.mockResolvedValueOnce(response(preview));
  const view = render(strict ? <StrictMode><RequestMeasureAction patientId={patientId} handleNavigatorReturn /></StrictMode> : <RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
  await screen.findByRole("button", { name: "Confirm complete import" });
  return view;
}
function switchMethods() {
  fireEvent.click(screen.getByRole("tab", { name: "Request measure" }));
  expect(screen.queryByRole("button", { name: "Confirm complete import" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Import evidence" }));
}
function closeAndReopen() {
  fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByText("Discard your unsaved changes?")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Collect evidence" }));
  expect(screen.getByRole("tab", { name: "Import evidence" })).toHaveAttribute("aria-selected", "true");
}

beforeEach(() => {
  vi.clearAllMocks(); mocks.fetch.mockReset(); mocks.configured = true;
  const state: any = structuredClone(initialDemoState);
  state.patients = [{ ...state.patients[0], id: patientId }, { ...state.patients[0], id: otherPatientId }];
  mocks.demo = { state, user: { id: "synthetic-clinician", role: "clinician" }, importEvidencePackage: vi.fn(), importMeasurement: vi.fn() };
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: "synthetic-token" } } });
  mocks.refresh.mockResolvedValue(undefined);
  vi.stubGlobal("fetch", mocks.fetch); vi.stubEnv("VITE_NAVIGATOR_IMPORT_ENABLED", "true");
  window.history.replaceState({}, "", `/#/clients/${patientId}/evidence`);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Navigator state survives collection dialog presentation changes", () => {
  it("retains the original family link through method switching and close/reopen without another request", async () => {
    mocks.fetch.mockResolvedValueOnce(response(request));
    render(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    openImports();
    fireEvent.click(screen.getByRole("button", { name: "Create transfer request" }));
    await screen.findByText(request.familyAuthorisationUrl);
    switchMethods();
    expect(screen.getByText(request.familyAuthorisationUrl)).toBeVisible();
    closeAndReopen();
    expect(screen.getByText(request.familyAuthorisationUrl)).toBeVisible();
    expect(screen.getByText("Awaiting family authorisation")).toBeVisible();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.getSession).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).toEqual({ patientId });
  });

  it("retains the authorised attempt and same-patient reason through both method changes and closure", async () => {
    await openAuthorisedPreview();
    fireEvent.change(screen.getByRole("textbox", { name: "Reason this is the same patient" }), { target: { value: "Family confirmed the preferred name." } });
    switchMethods();
    expect(screen.getByRole("textbox", { name: "Reason this is the same patient" })).toHaveValue("Family confirmed the preferred name.");
    closeAndReopen();
    expect(screen.getByRole("textbox", { name: "Reason this is the same patient" })).toHaveValue("Family confirmed the preferred name.");
    expect(screen.getByRole("button", { name: "Confirm complete import" })).toBeEnabled();
    expect(screen.getByText("synthetic-report.pdf")).toBeVisible();
    expect(window.location.search).toBe("?keep=yes");
    expect(window.history.state).toEqual({ threadlineNavigationIndex: 3 });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("does not replay a consumed callback in StrictMode after repeated method and dialog changes", async () => {
    await openAuthorisedPreview(true);
    switchMethods(); closeAndReopen(); switchMethods(); closeAndReopen();
    expect(screen.getByRole("button", { name: "Confirm complete import" })).toBeDisabled();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.fetch.mock.calls[0][0]).toBe("/api/navigator-import/preview");
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).toEqual({ requestId: "synthetic-request", authorisationCode: "synthetic-authorisation" });
  });

  it("does not consume callbacks in closed collection actions or unopened import tabs", async () => {
    window.history.replaceState({}, "", callback);
    mocks.fetch.mockResolvedValueOnce(response(preview));
    render(<RequestMeasureAction patientId={patientId} />);
    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Collect evidence" }));
    expect(mocks.getSession).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "Import evidence" }));
    await screen.findByRole("button", { name: "Confirm complete import" });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("gives only the canonical returned action one callback owner while the secondary import action stays closed", async () => {
    window.history.replaceState({}, "", callback);
    mocks.fetch.mockResolvedValueOnce(response(preview));
    render(<><RequestMeasureAction patientId={patientId} handleNavigatorReturn /><RequestMeasureAction patientId={patientId} mode="import" /></>);
    await screen.findByRole("button", { name: "Confirm complete import" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("blocks closure and method changes while previewing a callback", async () => {
    window.history.replaceState({}, "", callback);
    const pending = deferred<Response>(); mocks.fetch.mockReturnValueOnce(pending.promise);
    render(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeDisabled();
    expect(screen.getByRole("tab", { name: "Request measure" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Collect evidence" })).toBeInTheDocument();
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    await act(async () => pending.resolve(response(preview)));
    await screen.findByRole("button", { name: "Confirm complete import" });
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeEnabled();
  });

  it("blocks closure while creating a request then preserves its single returned link", async () => {
    const pending = deferred<Response>(); mocks.fetch.mockReturnValueOnce(pending.promise);
    render(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />); openImports();
    const create = screen.getByRole("button", { name: "Create transfer request" });
    fireEvent.click(create); fireEvent.click(create);
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeDisabled();
    expect(screen.getByRole("tab", { name: "Request measure" })).toBeDisabled();
    await act(async () => pending.resolve(response(request)));
    await screen.findByText(request.familyAuthorisationUrl);
    closeAndReopen();
    expect(screen.getByText(request.familyAuthorisationUrl)).toBeVisible();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("confirms the retained attempt once and keeps completion while refreshing and after reopening", async () => {
    await openAuthorisedPreview();
    fireEvent.change(screen.getByRole("textbox", { name: "Reason this is the same patient" }), { target: { value: "  Family confirmed the preferred name.  " } });
    switchMethods(); closeAndReopen();
    const commit = deferred<Response>(); const refresh = deferred<void>();
    mocks.fetch.mockReturnValueOnce(commit.promise); mocks.refresh.mockReturnValueOnce(refresh.promise);
    const confirm = screen.getByRole("button", { name: "Confirm complete import" });
    fireEvent.click(confirm); fireEvent.click(confirm);
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    expect(mocks.fetch.mock.calls[1][0]).toBe("/api/navigator-import/confirm");
    expect(JSON.parse(mocks.fetch.mock.calls[1][1].body)).toEqual({ attemptId: "synthetic-attempt", nameConfirmationReason: "Family confirmed the preferred name." });
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeDisabled();
    await act(async () => commit.resolve(response({ code: "committed", evidenceImportId: "synthetic-import" })));
    await screen.findByText("Imported", { exact: true });
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeDisabled();
    await act(async () => refresh.resolve());
    await screen.findByRole("button", { name: "Create another transfer request" });
    closeAndReopen();
    expect(screen.getByText("Imported", { exact: true })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Confirm complete import" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Reason this is the same patient" })).not.toBeInTheDocument();
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    mocks.fetch.mockResolvedValueOnce(response({ ...request, requestId: "second-request", familyAuthorisationUrl: "https://navigator.example.test/monitor-transfer?request=second-request" }));
    fireEvent.click(screen.getByRole("button", { name: "Create another transfer request" }));
    await screen.findByText("Awaiting family authorisation");
    expect(screen.queryByText("Imported", { exact: true })).not.toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
  });

  it("retains the saved-import acknowledgement when post-commit refresh fails", async () => {
    await openAuthorisedPreview();
    fireEvent.change(screen.getByRole("textbox", { name: "Reason this is the same patient" }), { target: { value: "Same patient confirmed." } });
    mocks.fetch.mockResolvedValueOnce(response({ code: "committed", evidenceImportId: "synthetic-import" }));
    mocks.refresh.mockRejectedValueOnce(new Error("synthetic refresh failure"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm complete import" }));
    await screen.findByText(/Navigator evidence was imported\. The record could not be refreshed/);
    closeAndReopen();
    expect(screen.getByText(/Navigator evidence was imported\. The record could not be refreshed/)).toBeVisible();
    expect(screen.getByText("Imported", { exact: true })).toBeVisible();
    expect(screen.queryByText(/Nothing was added/i)).not.toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it("retains an unconfirmed attempt and its reason after a lost confirmation response without replaying writes", async () => {
    await openAuthorisedPreview();
    fireEvent.change(screen.getByRole("textbox", { name: "Reason this is the same patient" }), { target: { value: "Same patient confirmed." } });
    mocks.fetch.mockRejectedValueOnce(new TypeError("synthetic connection loss"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm complete import" }));
    await screen.findByRole("alert"); closeAndReopen(); switchMethods();
    expect(screen.getByRole("alert")).toHaveTextContent("We could not confirm whether the import was saved.");
    expect(screen.getByRole("textbox", { name: "Reason this is the same patient" })).toHaveValue("Same patient confirmed.");
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("resets retained patient state before another patient collection action is opened", async () => {
    const view = await openAuthorisedPreview();
    fireEvent.change(screen.getByRole("textbox", { name: "Reason this is the same patient" }), { target: { value: "Private reason for first patient." } });
    view.rerender(<RequestMeasureAction patientId={otherPatientId} handleNavigatorReturn />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); openImports();
    expect(screen.getByText("Authorisation required")).toBeVisible();
    expect(screen.queryByText("synthetic-report.pdf")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("Private reason for first patient.")).not.toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("resets retained account state and does not expose it to a family or signed-out user", async () => {
    const view = await openAuthorisedPreview();
    fireEvent.change(screen.getByRole("textbox", { name: "Reason this is the same patient" }), { target: { value: "Private reason for first account." } });
    mocks.demo.user = { id: "second-clinician", role: "clinician" };
    view.rerender(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); openImports();
    expect(screen.getByText("Authorisation required")).toBeVisible();
    expect(screen.queryByText("synthetic-report.pdf")).not.toBeInTheDocument();
    mocks.demo.user = { id: "synthetic-family", role: "family" };
    view.rerender(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    expect(screen.queryByRole("button", { name: "Collect evidence" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    mocks.demo.user = null;
    view.rerender(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("ignores a stale request response after its patient scope is replaced", async () => {
    const pending = deferred<Response>(); mocks.fetch.mockReturnValueOnce(pending.promise);
    const view = render(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />); openImports();
    fireEvent.click(screen.getByRole("button", { name: "Create transfer request" }));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    view.rerender(<RequestMeasureAction patientId={otherPatientId} handleNavigatorReturn />);
    openImports();
    await act(async () => pending.resolve(response(request)));
    expect(screen.getByText("Authorisation required")).toBeVisible();
    expect(screen.queryByText(request.familyAuthorisationUrl)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create transfer request" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeEnabled();
  });

  it("keeps transfer callbacks dormant when disabled or unconfigured", () => {
    vi.stubEnv("VITE_NAVIGATOR_IMPORT_ENABLED", "false");
    window.history.replaceState({}, "", callback);
    const view = render(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    fireEvent.click(screen.getByRole("button", { name: "Collect evidence" }));
    fireEvent.click(screen.getByRole("tab", { name: "Import evidence" }));
    expect(screen.queryByText("Transfer from Navigator")).not.toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalled(); view.unmount();
    vi.stubEnv("VITE_NAVIGATOR_IMPORT_ENABLED", "true"); mocks.configured = false;
    render(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    expect(screen.getByRole("heading", { name: "Navigator is not connected" })).toBeVisible();
    expect(mocks.getSession).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("preserves discard protection for an edited questionnaire request while retaining Navigator state separately", () => {
    mocks.demo.state.instrumentDefinitions = [{ id: "active-measure", displayName: "Synthetic interface measure", isActive: true, definition: { eligibleInformants: ["parent"] } }];
    render(<RequestMeasureAction patientId={patientId} handleNavigatorReturn />);
    fireEvent.click(screen.getByRole("button", { name: "Collect evidence" }));
    fireEvent.change(screen.getByRole("combobox", { name: /Request type/ }), { target: { value: "review" } });
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.getByRole("heading", { name: "Discard your unsaved changes?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep editing" })).toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
