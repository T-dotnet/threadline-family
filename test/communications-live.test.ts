import { describe, expect, it } from "vitest";
import { validateDispatch, type CommunicationEnv, type DispatchRequest } from "../worker/communications";

const env: CommunicationEnv = {
  COMMUNICATION_ALLOWLIST: "owner@example.test,+61400000000",
  SMTP2GO_EMAIL_FROM: "support@threadline.com.au",
};

function request(overrides: Partial<DispatchRequest> = {}): DispatchRequest {
  return {
    idempotencyKey: "communication-test-123",
    templateKey: "account_security_notice",
    channel: "email",
    recipient: "owner@example.test",
    subject: "Threadline account notice",
    text: "A safe account notification.",
    html: "<p>A safe account notification.</p>",
    ...overrides,
  };
}

describe("restricted live communication validation", () => {
  it("requires the static owner allowlist for direct diagnostic dispatch", () => {
    expect(validateDispatch(request({ recipient: "other@example.test" }), env)).toBe("recipient_not_allowlisted");
  });

  it("permits an account-resolved recipient only on the internal queue path", () => {
    expect(validateDispatch(request({ recipient: "verified@example.test" }), env, false)).toBeNull();
  });

  it("rejects clinical content from notifications", () => {
    expect(validateDispatch(request({ text: "Your medication score changed." }), env)).toBe("sensitive_content_rejected");
  });

  it("enforces a single SMS unit", () => {
    expect(validateDispatch(request({ channel: "sms", recipient: "+61400000000", subject: undefined, html: undefined, text: "x".repeat(161) }), env)).toBe("sms_exceeds_one_unit");
  });
});
