import axe from "axe-core";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";

const hook: any = {
  state: initialDemoState,
  user: { ...initialDemoState.users[0], status: "approved" },
  createThreadConnectionRequest: vi.fn(),
  disconnectThreadConnection: vi.fn(),
  syncThreadConnection: vi.fn(),
  previewThreadInvitation: vi.fn(),
  establishThreadInvitation: vi.fn(),
};

vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
import { ConnectedProductsPanel } from "../src/app/ConnectedProductsPanel";

describe("Goal D3A connected-product accessibility", () => {
  it("has named controls, progressive disclosure and no serious automated violations", async () => {
    const { container } = render(<ConnectedProductsPanel />);
    expect(screen.getByRole("heading", { name: "Connected products" })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Connect a product"));
    expect(screen.getByLabelText("Single-use invitation code")).toBeInTheDocument();
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.filter((item) => ["critical", "serious"].includes(item.impact ?? ""))).toEqual([]);
  }, 15000);

  it("requires a confirmation sheet before disconnecting", async () => {
    hook.disconnectThreadConnection.mockResolvedValue(undefined);
    hook.state = {
      ...initialDemoState,
      productConnections: [{ id: "connection-d4", patientId: initialDemoState.patients[0].id, sourceSystem: "snap5", status: "active", currentGrantVersion: 1, feedCursor: 0, establishedAt: "2026-11-27T00:00:00.000Z", lastSuccessfulSyncAt: "2026-11-27T00:00:00.000Z", failureSince: null, disconnectedAt: null, disconnectReason: "", remoteRevokeStatus: "not_required", syncMode: "automatic", selectionMode: "all_eligible", pendingCount: 0, deadLetterCount: 0, currentItemCount: 1 }],
    };
    render(<ConnectedProductsPanel />);
    fireEvent.click(screen.getByText("Manage connection"));
    fireEvent.change(screen.getByLabelText("Reason for disconnecting SNAP-5"), { target: { value: "Synthetic family choice" } });
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    expect(screen.getByRole("dialog", { name: "Disconnect SNAP-5 and Threadline?" })).toBeInTheDocument();
    expect(hook.disconnectThreadConnection).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole("button", { name: "Disconnect" }).at(-1)!);
    await waitFor(() => expect(hook.disconnectThreadConnection).toHaveBeenCalledWith("connection-d4", "Synthetic family choice"));
    hook.state = initialDemoState;
  });

  it("protects a pending disconnection and reports a failure inside the shared dialog", async () => {
    let reject!: (error: Error) => void;
    hook.disconnectThreadConnection.mockReset().mockImplementation(() => new Promise((_resolve, rejectRequest) => { reject = rejectRequest; }));
    const patientId = initialDemoState.patients[0].id;
    hook.state = { ...initialDemoState, productConnections: [connection("pending-connection", patientId, "snap5")] };
    render(<ConnectedProductsPanel patientId={patientId} />);
    fireEvent.click(screen.getByText("Manage connection"));
    fireEvent.change(screen.getByLabelText("Reason for disconnecting SNAP-5"), { target: { value: "Synthetic test reason" } });
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    const dialog = screen.getByRole("dialog", { name: "Disconnect SNAP-5 and Threadline?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }));
    expect(within(dialog).getByRole("button", { name: "Close confirmation" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Keep connected" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(dialog).toBeInTheDocument();
    await act(async () => reject(new Error("Synthetic service unavailable")));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Synthetic service unavailable");
    expect(hook.disconnectThreadConnection).toHaveBeenCalledOnce();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep connected" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    hook.state = initialDemoState;
  });

  it("keeps connected-product summaries scoped to the patient workspace", () => {
    const mateo = { ...initialDemoState.patients[0], id: "patient-mateo", givenName: "Mateo" };
    const anika = { ...initialDemoState.patients[0], id: "patient-anika", givenName: "Anika" };
    hook.state = {
      ...initialDemoState,
      patients: [mateo, anika],
      measurementSessions: [session("session-mateo", mateo.id, "2026-10-01T00:00:00Z"), session("session-anika-1", anika.id, "2026-10-02T00:00:00Z"), session("session-anika-2", anika.id, "2026-10-03T00:00:00Z")],
      everydayObservations: [], strengthReflections: [], personalisedGoals: [], childStructuredContributions: [],
      productConnections: [
        connection("connection-mateo", mateo.id, "snap5"),
        connection("connection-anika", anika.id, "navigator"),
      ],
      receivedThreadItems: [
        received("received-mateo", mateo.id, "connection-mateo", "Mateo SNAP-5 information"),
        received("received-anika", anika.id, "connection-anika", "Anika Navigator information"),
      ],
      threadActivity: [
        activity("activity-mateo", mateo.id, "connection-mateo"),
        activity("activity-anika", anika.id, "connection-anika"),
      ],
    };
    render(<ConnectedProductsPanel patientId={anika.id} />);
    expect(screen.getByText("Anika: 3 contributions from family.")).toBeInTheDocument();
    expect(screen.queryByText(/Mateo:/)).not.toBeInTheDocument();
    expect(screen.getAllByText("Threadline Navigator").length).toBeGreaterThan(0);
    expect(screen.queryByText("Mateo SNAP-5 information")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Information shared with Threadline"));
    expect(screen.getByText("navigator private item")).toBeInTheDocument();
    expect(screen.queryByText("snap5 private item")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Thread activity"));
    expect(screen.getByText("Added to your Thread from Threadline Navigator.")).toBeInTheDocument();
    expect(screen.queryByText("Added to your Thread from SNAP-5.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Child")).toBeDisabled();
    hook.state = initialDemoState;
  });

  it("does not retain another child's connection after the selected child changes", () => {
    const mateo = { ...initialDemoState.patients[0], id: "patient-mateo", givenName: "Mateo" };
    const anika = { ...initialDemoState.patients[0], id: "patient-anika", givenName: "Anika" };
    hook.state = {
      ...initialDemoState,
      patients: [mateo, anika],
      measurementSessions: [], everydayObservations: [], strengthReflections: [], personalisedGoals: [], childStructuredContributions: [],
      productConnections: [connection("connection-mateo", mateo.id, "snap5"), connection("connection-anika", anika.id, "navigator")],
      receivedThreadItems: [received("received-mateo", mateo.id, "connection-mateo", "Mateo SNAP-5 information"), received("received-anika", anika.id, "connection-anika", "Anika Navigator information")],
      threadActivity: [activity("activity-mateo", mateo.id, "connection-mateo"), activity("activity-anika", anika.id, "connection-anika")],
    };
    render(<ConnectedProductsPanel />);
    expect(screen.getByRole("heading", { name: "SNAP-5" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Threadline Navigator" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Child"), { target: { value: anika.id } });
    expect(screen.getByRole("heading", { name: "Threadline Navigator" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "SNAP-5" })).not.toBeInTheDocument();
    hook.state = initialDemoState;
  });
});

function session(id: string, patientId: string, submittedAt: string) {
  return { id, patientId, requestId: null, instrumentKey: "swan", instrumentVersion: "interim-1", definitionHash: "synthetic", informant: "parent" as const, status: "submitted" as const, context: { purpose: "Synthetic regression", source: "test" }, startedAt: submittedAt, savedAt: submittedAt, submittedAt, contributorId: null, invitationId: null, contributorLabel: "Parent", assistance: {}, responses: [] };
}

function connection(id: string, patientId: string, sourceSystem: "snap5" | "navigator") {
  return { id, patientId, sourceSystem, status: "active" as const, currentGrantVersion: 1, feedCursor: 0, establishedAt: "2026-11-27T00:00:00.000Z", lastSuccessfulSyncAt: "2026-11-27T00:00:00.000Z", failureSince: null, disconnectedAt: null, disconnectReason: "", remoteRevokeStatus: "not_required", syncMode: "automatic" as const, selectionMode: "all_eligible" as const, pendingCount: 0, deadLetterCount: 0, currentItemCount: 1 };
}

function received(id: string, patientId: string, connectionId: string, title: string) {
  const originSystem = connectionId.includes("mateo") ? "snap5" as const : "navigator" as const;
  return { id, patientId, connectionId, itemKey: id, itemVersion: 1, contract: "evidence-package/1.1" as const, category: `${originSystem}_private_item`, instrumentKey: null, instrumentVersion: null, originSystem, originRecordId: id, originVersion: 1, currentStatus: "current" as const, clinicalStatus: "family_provided_history" as const, baselineStatus: "not_baseline" as const, derivativeReviewRequired: false, provenanceRoutes: [], itemSnapshot: { payload: { title, informant: { role: "parent", displayName: "Parent" }, observedOn: "2026-11-27" } }, receivedAt: "2026-11-27T00:00:00.000Z" };
}

function activity(id: string, patientId: string, connectionId: string) {
  return { id, patientId, connectionId, event: "sync.item_committed", actorType: "system", occurredAt: "2026-11-27T00:00:00.000Z", detail: {} };
}
