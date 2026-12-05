import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { beforeAppNavigation } from "../src/app/app-navigation";
import { NavigatorEvidenceImport } from "../src/app/NavigatorEvidenceImport";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  refresh: vi.fn(),
  fetch: vi.fn(),
  configured: true,
  user: { id: "clinician-test", role: "clinician" } as { id: string; role: string } | null,
}));

vi.mock("../src/lib/supabase", () => ({ get supabase() { return mocks.configured ? { auth: { getSession: mocks.getSession } } : null; } }));
vi.mock("../src/app/use-demo", () => ({ useDemo: () => ({ user: mocks.user, refresh: mocks.refresh }) }));

const patientId = "00000000-0000-4000-8000-000000000001";
const requestId = "00000000-0000-4000-8000-000000000002";
const attemptId = "00000000-0000-4000-8000-000000000003";
const authorisationCode = "synthetic-family-authorisation";
const callbackUrl = `/?keep=yes&navigator_request=${requestId}&navigator_code=${authorisationCode}#/clients/${patientId}/evidence/history`;
const requestResult = {
  requestId,
  expiresAt: "2026-12-04T00:00:00Z",
  familyAuthorisationUrl: "https://navigator.example.test/monitor-transfer?request=synthetic",
};

function previewResult(overrides: Record<string, unknown> = {}) {
  return {
    attemptId,
    match: { status: "match", reason: "patient_details_match" },
    package: { sourceVersion: "synthetic-v1", items: [{ id: "synthetic-item-1" }, { id: "synthetic-item-2" }], seal: { sealedAt: "2026-12-01T00:00:00Z" } },
    pdf: { filename: "synthetic-report.pdf", sha256: "a".repeat(64), size: 4096 },
    alreadyImported: null,
    ...overrides,
  };
}

function response(body: unknown, ok = true) {
  return { ok, json: vi.fn().mockResolvedValue(body) } as unknown as Response;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function expectPost(index: number, path: string, body: unknown) {
  expect(mocks.fetch).toHaveBeenNthCalledWith(index, path, {
    method: "POST",
    headers: { Authorization: "Bearer synthetic-session-token", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function openPreview(result = previewResult(), strict = false) {
  window.history.replaceState({ threadlineNavigationIndex: 7, retained: true }, "", callbackUrl);
  mocks.fetch.mockResolvedValueOnce(response(result));
  render(strict ? <StrictMode><NavigatorEvidenceImport patientId={patientId} /></StrictMode> : <NavigatorEvidenceImport patientId={patientId} />);
  await screen.findByRole("button", { name: "Confirm complete import" });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.configured = true;
  mocks.user = { id: "clinician-test", role: "clinician" };
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: "synthetic-session-token" } } });
  mocks.refresh.mockResolvedValue(undefined);
  mocks.fetch.mockReset();
  vi.stubGlobal("fetch", mocks.fetch);
  window.history.replaceState({}, "", `/#/clients/${patientId}/evidence/history`);
});

afterEach(() => { vi.unstubAllGlobals(); });

describe("Navigator transfer feature parity", () => {
  it("creates the authenticated family request and never labels an unapproved request as authorised", async () => {
    mocks.fetch.mockResolvedValueOnce(response(requestResult));
    render(<NavigatorEvidenceImport patientId={patientId} />);
    expect(screen.getByText("Authorisation required")).toBeInTheDocument();
    expect(screen.queryByText("Family authorised")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create transfer request" }));
    await screen.findByText("Awaiting family authorisation");
    expectPost(1, "/api/navigator-import/requests", { patientId });
    expect(screen.getByText(requestResult.familyAuthorisationUrl)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy link" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Open Navigator" })).toBeEnabled();
    expect(screen.queryByText("Family authorised")).not.toBeInTheDocument();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("prevents a repeated request while its authenticated response is pending", async () => {
    const pending = deferred<Response>();
    const onBusyChange = vi.fn();
    mocks.fetch.mockReturnValueOnce(pending.promise);
    render(<NavigatorEvidenceImport patientId={patientId} onBusyChange={onBusyChange} />);
    const button = screen.getByRole("button", { name: "Create transfer request" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Preparing transfer..." })).toBeDisabled();
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    await act(async () => pending.resolve(response(requestResult)));
    await screen.findByText("Awaiting family authorisation");
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(true);
  });

  it("previews the family callback once in StrictMode and retains unrelated URL and history state", async () => {
    await openPreview(previewResult(), true);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expectPost(1, "/api/navigator-import/preview", { requestId, authorisationCode });
    expect(screen.getByText("Family authorised")).toBeInTheDocument();
    expect(screen.getByText("Patient details match")).toBeInTheDocument();
    expect(screen.getByText("2 structured items · release synthetic-v1")).toBeInTheDocument();
    expect(screen.getByText("synthetic-report.pdf")).toBeInTheDocument();
    expect(window.location.search).toBe("?keep=yes");
    expect(window.location.hash).toBe(`#/clients/${patientId}/evidence/history`);
    expect(window.history.state).toEqual({ threadlineNavigationIndex: 7, retained: true });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("requires a nonempty same-patient reason and submits the trimmed reason on confirmation", async () => {
    await openPreview(previewResult({ match: { status: "name_confirmation_required", reason: "first_name_mismatch" } }));
    const confirm = screen.getByRole("button", { name: "Confirm complete import" });
    const reason = screen.getByRole("textbox", { name: "Reason this is the same patient" });
    expect(confirm).toBeDisabled();
    fireEvent.change(reason, { target: { value: "   " } });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    fireEvent.change(reason, { target: { value: "  Family confirmed the preferred name.  " } });
    expect(confirm).toBeEnabled();
    mocks.fetch.mockResolvedValueOnce(response({ code: "committed", evidenceImportId: "synthetic-import" }));
    fireEvent.click(confirm);
    await screen.findByText("Navigator evidence and the original report were imported as one complete record.");
    expectPost(2, "/api/navigator-import/confirm", { attemptId, nameConfirmationReason: "Family confirmed the preferred name." });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("confirms once, blocks navigation while committing, then refreshes the imported record", async () => {
    await openPreview();
    const commit = deferred<Response>();
    const refresh = deferred<void>();
    mocks.fetch.mockReturnValueOnce(commit.promise);
    mocks.refresh.mockReturnValueOnce(refresh.promise);
    const confirm = screen.getByRole("button", { name: "Confirm complete import" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    expectPost(2, "/api/navigator-import/confirm", { attemptId });
    expect(screen.getByRole("button", { name: "Importing..." })).toBeDisabled();
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    await act(async () => commit.resolve(response({ code: "committed", evidenceImportId: "synthetic-import" })));
    await screen.findByText("Imported", { exact: true });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Confirm complete import" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Preparing transfer..." })).toBeDisabled();
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(false);
    await act(async () => refresh.resolve());
    await screen.findByRole("button", { name: "Create another transfer request" });
    expect(window.dispatchEvent(new Event(beforeAppNavigation, { cancelable: true }))).toBe(true);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps the confirmed import acknowledged when refreshing the record fails", async () => {
    await openPreview();
    mocks.fetch.mockResolvedValueOnce(response({ code: "committed", evidenceImportId: "synthetic-import" }));
    mocks.refresh.mockRejectedValueOnce(new Error("synthetic refresh failure"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm complete import" }));
    const notice = await screen.findByText(/Navigator evidence was imported\. The record could not be refreshed/);
    expect(notice.closest('[role="status"]')).toHaveClass("bg-warning-light");
    expect(screen.getByText("Imported", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText(/Nothing was added/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm complete import" })).not.toBeInTheDocument();
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps the collection dialog busy for callback preview, confirmation, and the final refresh", async () => {
    const preview = deferred<Response>();
    const commit = deferred<Response>();
    const refresh = deferred<void>();
    const onBusyChange = vi.fn();
    window.history.replaceState({}, "", callbackUrl);
    mocks.fetch.mockReturnValueOnce(preview.promise);
    mocks.refresh.mockReturnValueOnce(refresh.promise);
    render(<NavigatorEvidenceImport patientId={patientId} onBusyChange={onBusyChange} />);
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    await act(async () => preview.resolve(response(previewResult())));
    await screen.findByRole("button", { name: "Confirm complete import" });
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    mocks.fetch.mockReturnValueOnce(commit.promise);
    fireEvent.click(screen.getByRole("button", { name: "Confirm complete import" }));
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    await act(async () => commit.resolve(response({ code: "committed", evidenceImportId: "synthetic-import" })));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    await act(async () => refresh.resolve());
    await screen.findByRole("button", { name: "Create another transfer request" });
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });

  it("releases a dialog busy lock on unmount without stale work locking another dialog", async () => {
    const pending = deferred<Response>();
    const onBusyChange = vi.fn();
    mocks.fetch.mockReturnValueOnce(pending.promise);
    const view = render(<NavigatorEvidenceImport patientId={patientId} onBusyChange={onBusyChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Create transfer request" }));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    view.unmount();
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    const callsAtUnmount = onBusyChange.mock.calls.length;
    await act(async () => pending.resolve(response(requestResult)));
    expect(onBusyChange).toHaveBeenCalledTimes(callsAtUnmount);
  });

  it("prevents a previously imported release from being confirmed again", async () => {
    await openPreview(previewResult({ attemptId: null, alreadyImported: { committed_at: "2026-12-01T00:00:00Z" } }));
    expect(screen.getByText("Previously imported")).toBeInTheDocument();
    expect(screen.getByText(/This release was already imported on/)).toBeInTheDocument();
    const confirm = screen.getByRole("button", { name: "Confirm complete import" });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("cannot confirm an incomplete preview without an attempt ID", async () => {
    await openPreview(previewResult({ attemptId: null }));
    expect(screen.getByRole("button", { name: "Confirm complete import" })).toBeDisabled();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("retains the preview and entered reason when the confirmation outcome is unknown", async () => {
    await openPreview(previewResult({ match: { status: "name_confirmation_required", reason: "first_name_mismatch" } }));
    const reason = screen.getByRole("textbox", { name: "Reason this is the same patient" });
    fireEvent.change(reason, { target: { value: "Family confirmed this identity." } });
    mocks.fetch.mockRejectedValueOnce(new TypeError("synthetic connection loss"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm complete import" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not confirm whether the import was saved. Check the refreshed record before trying again.");
    expect(reason).toHaveValue("Family confirmed this identity.");
    expect(screen.queryByText(/Nothing was added/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Imported", { exact: true })).not.toBeInTheDocument();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("requires the server's committed response before claiming an import succeeded", async () => {
    await openPreview();
    mocks.fetch.mockResolvedValueOnce(response({ code: "pending" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm complete import" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The server did not confirm a completed import.");
    expect(screen.queryByText("Imported", { exact: true })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm complete import" })).toBeEnabled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("shows setup requirements and preserves callback credentials when the environment has no auth client", () => {
    mocks.configured = false;
    window.history.replaceState({}, "", callbackUrl);
    render(<NavigatorEvidenceImport patientId={patientId} />);
    expect(screen.getByRole("heading", { name: "Navigator is not connected" })).toBeInTheDocument();
    expect(screen.getByText(/Navigator transfers are not configured in this environment/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create transfer request" })).not.toBeInTheDocument();
    expect(screen.queryByText("Family authorised")).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("navigator_code")).toBe(authorisationCode);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.getSession).not.toHaveBeenCalled();
  });

  it("reports an unavailable transfer service without fabricating an authorisation link", async () => {
    mocks.fetch.mockResolvedValueOnce(response({ code: "navigator_import_not_available" }, false));
    render(<NavigatorEvidenceImport patientId={patientId} />);
    fireEvent.click(screen.getByRole("button", { name: "Create transfer request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The Navigator transfer service is not available in this environment.");
    expect(screen.queryByText("Share this private link with the family")).not.toBeInTheDocument();
    expect(screen.queryByText("Family authorised")).not.toBeInTheDocument();
  });

  it("rejects a successful HTTP response that lacks the expected request or preview contract", async () => {
    mocks.fetch.mockResolvedValueOnce(response({ code: "unexpected" }));
    const view = render(<NavigatorEvidenceImport patientId={patientId} />);
    fireEvent.click(screen.getByRole("button", { name: "Create transfer request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The transfer service did not return a valid authorisation link.");
    view.unmount();
    window.history.replaceState({}, "", callbackUrl);
    mocks.fetch.mockResolvedValueOnce(response({ code: "unexpected" }));
    render(<NavigatorEvidenceImport patientId={patientId} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("The transfer service did not return a complete preview.");
    expect(screen.queryByRole("button", { name: "Confirm complete import" })).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("navigator_code")).toBe(authorisationCode);
  });

  it("shows authentication failure without sending an unauthenticated request", async () => {
    mocks.getSession.mockResolvedValueOnce({ data: { session: null } });
    render(<NavigatorEvidenceImport patientId={patientId} />);
    fireEvent.click(screen.getByRole("button", { name: "Create transfer request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign in again before continuing.");
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(screen.getByText("Authorisation required")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create transfer request" })).toBeEnabled();
  });

  it("keeps a failed unauthenticated callback for a later signed-in return", async () => {
    window.history.replaceState({}, "", callbackUrl);
    mocks.getSession.mockResolvedValueOnce({ data: { session: null } });
    render(<NavigatorEvidenceImport patientId={patientId} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign in again before continuing.");
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(new URLSearchParams(window.location.search).get("navigator_code")).toBe(authorisationCode);
    expect(screen.queryByText("Family authorised")).not.toBeInTheDocument();
  });

  it("keeps backend preview rejection visible without clearing the return address", async () => {
    window.history.replaceState({}, "", callbackUrl);
    mocks.fetch.mockResolvedValueOnce(response({ code: "patient_match_blocked:date_of_birth_mismatch" }, false));
    render(<NavigatorEvidenceImport patientId={patientId} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("patient_match_blocked:date_of_birth_mismatch");
    expect(screen.queryByRole("button", { name: "Confirm complete import" })).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("navigator_request")).toBe(requestId);
    expect(screen.queryByText("Family authorised")).not.toBeInTheDocument();
  });

  it("does not expose clinician transfer actions to a family user or signed-out user", () => {
    window.history.replaceState({}, "", callbackUrl);
    mocks.user = { id: "family-test", role: "family" };
    const view = render(<NavigatorEvidenceImport patientId={patientId} />);
    expect(screen.queryByText("Import from Navigator")).not.toBeInTheDocument();
    mocks.user = null;
    view.rerender(<NavigatorEvidenceImport patientId={patientId} />);
    expect(screen.queryByText("Import from Navigator")).not.toBeInTheDocument();
    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("does not carry a request into a different patient record", async () => {
    mocks.fetch.mockResolvedValueOnce(response(requestResult));
    const view = render(<NavigatorEvidenceImport patientId={patientId} />);
    fireEvent.click(screen.getByRole("button", { name: "Create transfer request" }));
    await screen.findByText("Awaiting family authorisation");
    view.rerender(<NavigatorEvidenceImport patientId="00000000-0000-4000-8000-000000000099" />);
    expect(screen.getByText("Authorisation required")).toBeInTheDocument();
    expect(screen.queryByText(requestResult.familyAuthorisationUrl)).not.toBeInTheDocument();
  });
});
