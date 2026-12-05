import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("../src/lib/supabase", () => ({ supabase: { rpc } }));
import { ExternalCollection } from "../src/app/ExternalCollection";

const definition = {
  key: "swan", version: "synthetic-v1", displayName: "Synthetic questionnaire", description: "Synthetic test definition",
  instructions: ["Choose one response."], completionText: ["Review before submitting."], eligibleInformants: ["teacher", "child"],
  items: [{ key: "item-1", prompt: "Completes a familiar task", responseType: "single_choice", required: true, domainKey: "attention", options: [{ value: -1, label: "Below" }, { value: 0, label: "Average" }, { value: 1, label: "Above" }] }],
  domains: [{ key: "attention", label: "Attention" }], scoring: { key: "mean", version: "1", method: "domain_mean" },
};

function view(role: "teacher" | "child") {
  return { patientGivenName: "Priya", requestedBy: "Dr Maya Chen", recipientRole: role, recipientDescription: "The requesting clinician and authorised care team", expiresAt: "2026-12-10T10:00:00.000Z", status: "pending", definition, sessionId: null, sessionStatus: null, savedAt: null, responses: [], participationNotice: role === "teacher" ? { key: "teacher_participation", version: 1, content: "Authoritative teacher notice.", contentHash: "a".repeat(64) } : { key: "youth_participation", version: 1, content: "Authoritative youth participation notice.", contentHash: "b".repeat(64) } };
}

describe("external collection participation boundaries", () => {
  beforeEach(() => { rpc.mockReset(); });

  it("requires a teacher to acknowledge purpose and sharing before the server call", async () => {
    rpc.mockResolvedValueOnce({ data: view("teacher"), error: null }).mockResolvedValueOnce({ data: "session-teacher", error: null });
    render(<ExternalCollection token="teacher-token" />);
    const begin = await screen.findByRole("button", { name: "Begin questionnaire" });
    expect(screen.getByText("Teacher questionnaire")).toBeInTheDocument();
    expect(screen.queryByText("teacher questionnaire")).not.toBeInTheDocument();
    expect(begin).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/acknowledge teacher participation notice version 1/));
    expect(begin).toBeEnabled();
    fireEvent.click(begin);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("start_invited_measurement_session", { p_token: "teacher-token", p_assistance: { completionMode: "independent", assistantRole: null, assistanceType: null, responsesEnteredBy: "respondent", wordingUnchanged: true, participationNoticeAcknowledged: true, participationNoticeVersion: 1, participationNoticeHash: "a".repeat(64), patientScoped: true } }));
    expect(await screen.findByText("Synthetic questionnaire")).toBeInTheDocument();
  });

  it("requires explicit youth assent, sharing acknowledgement and the versioned participation notice", async () => {
    rpc.mockResolvedValueOnce({ data: view("child"), error: null }).mockResolvedValueOnce({ data: "session-child", error: null });
    render(<ExternalCollection token="child-token" />);
    const begin = await screen.findByRole("button", { name: "Begin questionnaire" });
    fireEvent.click(screen.getByLabelText(/agree to take part/));
    expect(begin).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/care team will receive my answers/));
    expect(begin).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/read and understood this participation information/));
    expect(begin).toBeEnabled();
    fireEvent.click(begin);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("start_invited_measurement_session", { p_token: "child-token", p_assistance: { completionMode: "independent", assistantRole: null, assistanceType: null, responsesEnteredBy: "respondent", wordingUnchanged: true, assentConfirmed: true, sharingAcknowledged: true, participationNoticeAcknowledged: true, participationNoticeVersion: 1, participationNoticeHash: "b".repeat(64), patientScoped: true } }));
    expect(await screen.findByText("Synthetic questionnaire")).toBeInTheDocument();
  });

  it("preserves respondent and assistant attribution when practical help is used", async () => {
    rpc.mockResolvedValueOnce({ data: view("teacher"), error: null }).mockResolvedValueOnce({ data: "session-assisted", error: null });
    render(<ExternalCollection token="assisted-token" />);
    const begin = await screen.findByRole("button", { name: "Begin questionnaire" });
    fireEvent.click(screen.getByLabelText(/acknowledge teacher participation notice version 1/));
    fireEvent.change(screen.getByLabelText("Completion mode"), { target: { value: "with_help" } });
    fireEvent.change(screen.getByLabelText("Helper role"), { target: { value: "educator" } });
    fireEvent.change(screen.getByLabelText("Help provided"), { target: { value: "data_entry" } });
    fireEvent.change(screen.getByLabelText("Responses entered by"), { target: { value: "assistant" } });
    fireEvent.click(begin);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("start_invited_measurement_session", { p_token: "assisted-token", p_assistance: { completionMode: "with_help", assistantRole: "educator", assistanceType: "data_entry", responsesEnteredBy: "assistant", wordingUnchanged: true, participationNoticeAcknowledged: true, participationNoticeVersion: 1, participationNoticeHash: "a".repeat(64), patientScoped: true } }));
  });

  it("fails safely with an unavailable or expired invitation", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Invitation is invalid or unavailable" } });
    render(<ExternalCollection token="expired-token" />);
    expect(await screen.findByRole("heading", { name: "This link is unavailable" })).toBeInTheDocument();
    expect(screen.getByText("Invitation is invalid or unavailable")).toBeInTheDocument();
  });

  it("keeps optional teacher-reported school supports with the invited submission", async () => {
    rpc.mockResolvedValueOnce({ data: view("teacher"), error: null })
      .mockResolvedValueOnce({ data: "session-teacher", error: null })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: "result-teacher", error: null });
    render(<ExternalCollection token="teacher-support-token" />);
    fireEvent.click(await screen.findByLabelText(/acknowledge teacher participation notice version 1/));
    fireEvent.click(screen.getByRole("button", { name: "Begin questionnaire" }));
    await screen.findByText(/Completes a familiar task/);
    fireEvent.click(screen.getByRole("button", { name: "Average" }));
    const supports = await screen.findByLabelText(/Supports and adjustments currently provided at school/);
    fireEvent.change(supports, { target: { value: "Visual schedule and movement breaks." } });
    fireEvent.click(screen.getByRole("button", { name: "Submit response" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("save_invited_teacher_school_supports", { p_token: "teacher-support-token", p_supports: "Visual schedule and movement breaks." }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Response received" })).toBeInTheDocument());
  });
});
