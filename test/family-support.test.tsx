import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";
import { AccountOperationsPanel } from "../src/app/AccountOperationsPanel";

let hook: any;
vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));

beforeEach(() => {
  const state = structuredClone(initialDemoState);
  state.patients.push({ ...state.patients[0], id: "second-child", givenName: "Alex" });
  hook = {
    state,
    user: state.users.find((user) => user.role === "family"),
    store: { accessiblePatients: () => state.patients },
    createSupportRequest: vi.fn().mockResolvedValue(undefined),
    recordOperationalEvent: vi.fn().mockResolvedValue(undefined),
  };
});

function supportPanel() {
  const onNotice = vi.fn(), onError = vi.fn();
  const view = render(<AccountOperationsPanel section="support" supportPatientId="second-child" onNotice={onNotice} onError={onError} />);
  return { ...view, onNotice, onError };
}

describe("Family support", () => {
  it("keeps each quick link scoped to the selected child rather than the first family record", () => {
    supportPanel();
    expect(screen.getByRole("link", { name: /Assessment/ })).toHaveAttribute("href", "#/family/second-child/evidence");
    expect(screen.getByRole("link", { name: /Your story/ })).toHaveAttribute("href", "#/family/second-child/understanding");
    expect(screen.getByRole("link", { name: /Care team/ })).toHaveAttribute("href", "#/family/second-child/sharing/messages");
  });

  it("submits a priority privacy request once while pending and clears the subject after success", async () => {
    let completeRequest!: () => void;
    hook.createSupportRequest.mockImplementation(() => new Promise<void>((resolve) => { completeRequest = resolve; }));
    const { onNotice, onError } = supportPanel();
    const subject = screen.getByLabelText("Brief subject");
    const submit = screen.getByRole("button", { name: "Request support" });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "privacy" } });
    fireEvent.change(subject, { target: { value: "Account privacy settings" } });

    act(() => {
      fireEvent.submit(subject.closest("form")!);
      fireEvent.submit(subject.closest("form")!);
    });

    expect(hook.createSupportRequest).toHaveBeenCalledExactlyOnceWith({
      category: "privacy",
      urgency: "priority",
      subject: "Account privacy settings",
      description: "No patient-specific information supplied.",
    });
    expect(submit).toBeDisabled();
    expect(onNotice).not.toHaveBeenCalled();

    await act(async () => { completeRequest(); });

    await waitFor(() => expect(subject).toHaveValue(""));
    expect(submit).toBeEnabled();
    expect(hook.recordOperationalEvent).toHaveBeenCalledExactlyOnceWith("support.request", "completed", null, { category: "privacy" });
    expect(onNotice).toHaveBeenCalledOnce();
    expect(onError).not.toHaveBeenCalled();
  });

  it("retains a failed request for correction or retry and reports the error", async () => {
    hook.createSupportRequest.mockRejectedValueOnce(new Error("Support is temporarily unavailable."));
    const { onNotice, onError } = supportPanel();
    const subject = screen.getByLabelText("Brief subject");
    const category = screen.getByLabelText("Category");
    const submit = screen.getByRole("button", { name: "Request support" });
    fireEvent.change(category, { target: { value: "measurement_completion" } });
    fireEvent.change(subject, { target: { value: "Unable to open questionnaires" } });
    fireEvent.submit(subject.closest("form")!);

    await waitFor(() => expect(onError).toHaveBeenCalledExactlyOnceWith("Support is temporarily unavailable."));
    expect(subject).toHaveValue("Unable to open questionnaires");
    expect(category).toHaveValue("measurement_completion");
    expect(submit).toBeEnabled();
    expect(onNotice).not.toHaveBeenCalled();
    expect(hook.recordOperationalEvent).not.toHaveBeenCalled();

    fireEvent.submit(subject.closest("form")!);
    await waitFor(() => expect(onNotice).toHaveBeenCalledOnce());
    expect(hook.createSupportRequest).toHaveBeenCalledTimes(2);
    expect(subject).toHaveValue("");
  });
});
