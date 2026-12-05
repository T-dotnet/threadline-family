import { afterEach, describe, expect, it, vi } from "vitest";
import { assertSafeCommunicationPayload, isProductionDeliveryLocked, renderCommunicationTemplate } from "../src/domain/communications";
import type { CommunicationTemplate } from "../src/domain/model";
import { handleCommunicationDispatch, handleCommunicationProcess, validateDispatch } from "../worker/communications";

const emailTemplate: CommunicationTemplate = {
  id: "template-1", key: "measurement_request", channel: "email", version: 1,
  displayName: "Measurement request", purpose: "Request a contribution",
  subjectTemplate: "A questionnaire is ready", bodyTemplate: "Due {{due_date}}. {{action_url}}",
  htmlTemplate: "<h1>A questionnaire is ready</h1><p>Due {{due_date}}.</p><a href=\"{{action_url}}\">Open Monitor</a>",
  mandatory: false, active: true, contentPolicy: { clinical_content: false },
};

describe("transactional communication safety", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("renders accessible branded email and a plain-text alternative", () => {
    const rendered = renderCommunicationTemplate(emailTemplate, { due_date: "15 December 2026", action_url: "https://monitor.threadline.com.au/" });
    expect(rendered.subject).toBe("A questionnaire is ready");
    expect(rendered.text).toContain("15 December 2026");
    expect(rendered.html).toContain('alt="Threadline"');
    expect(rendered.html).toContain("Private evaluation environment. Synthetic records only.");
    expect(rendered.html).not.toContain("background:#fbefd9");
    expect(rendered.html).not.toContain("monitored continuously");
  });

  it("rejects clinical data keys from ordinary notification payloads", () => {
    expect(() => assertSafeCommunicationPayload({ diagnosis: "synthetic" })).toThrow(/Sensitive field/);
    expect(() => assertSafeCommunicationPayload({ measurement_score: 12 })).toThrow(/Sensitive field/);
  });

  it("enforces the single-unit SMS limit", () => {
    const template = { ...emailTemplate, channel: "sms" as const, subjectTemplate: "", htmlTemplate: "", bodyTemplate: "x".repeat(161) };
    expect(() => renderCommunicationTemplate(template, {})).toThrow(/160-character/);
  });

  it("keeps production delivery locked", () => {
    expect(isProductionDeliveryLocked(null)).toBe(true);
    expect(isProductionDeliveryLocked({ productionDeliveryEnabled: false, environmentMode: "restricted_test" })).toBe(true);
  });

  it("requires an allowlisted recipient and rejects clinical content at the Worker boundary", () => {
    const env = { COMMUNICATION_ALLOWLIST: "synthetic@example.com", SMTP2GO_EMAIL_FROM: "monitor@threadline.com.au" };
    const safe = { idempotencyKey: "event-12345", templateKey: "measurement_request", channel: "email" as const, recipient: "synthetic@example.com", subject: "Questionnaire ready", html: "<p>Open securely</p>", text: "A questionnaire is ready." };
    expect(validateDispatch(safe, env)).toBeNull();
    expect(validateDispatch({ ...safe, recipient: "other@example.com" }, env)).toBe("recipient_not_allowlisted");
    expect(validateDispatch({ ...safe, text: "Your medication score is ready" }, env)).toBe("sensitive_content_rejected");
  });

  it("keeps both Worker delivery entry points disabled outside restricted test mode", async () => {
    const direct = await handleCommunicationDispatch(new Request("https://monitor.example/api/communications/dispatch", { method: "POST" }), { COMMUNICATION_MODE: "synthetic" });
    const queue = await handleCommunicationProcess(new Request("https://monitor.example/api/communications/process", { method: "POST" }), { COMMUNICATION_MODE: "synthetic" });
    expect(direct.status).toBe(503);
    expect(queue.status).toBe(503);
    await expect(direct.json()).resolves.toMatchObject({ code: "external_delivery_disabled" });
  });

  it("requires an additional explicit flag for the direct delivery endpoint", async () => {
    const response = await handleCommunicationDispatch(new Request("https://monitor.example/api/communications/dispatch", { method: "POST" }), { COMMUNICATION_MODE: "restricted_test" });
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ code: "direct_dispatch_disabled" });
  });

  it("rejects unsupported methods, missing provider configuration, invalid credentials and invalid JSON", async () => {
    const base = { COMMUNICATION_MODE: "restricted_test", COMMUNICATION_DIRECT_DISPATCH: "enabled", COMMUNICATION_DISPATCH_SECRET: "correct-secret", SMTP2GO_API_KEY: "provider-key" };
    expect((await handleCommunicationDispatch(new Request("https://monitor.example/api/communications/dispatch"), base)).status).toBe(405);
    expect((await handleCommunicationDispatch(new Request("https://monitor.example/api/communications/dispatch", { method: "POST" }), { ...base, SMTP2GO_API_KEY: undefined })).status).toBe(403);
    expect((await handleCommunicationDispatch(new Request("https://monitor.example/api/communications/dispatch", { method: "POST", headers: { "X-Threadline-Dispatch-Key": "wrong" } }), base)).status).toBe(403);
    const invalid = await handleCommunicationDispatch(new Request("https://monitor.example/api/communications/dispatch", { method: "POST", headers: { "X-Threadline-Dispatch-Key": "correct-secret" }, body: "{" }), base);
    expect(invalid.status).toBe(400);
    await expect(invalid.json()).resolves.toMatchObject({ code: "invalid_json" });
  });

  it("dispatches only a safe allowlisted email and preserves provider acceptance evidence", async () => {
    const provider = vi.fn(async () => Response.json({ request_id: "request-1", data: { email_id: "email-1", failed: 0 } }, { status: 200 }));
    vi.stubGlobal("fetch", provider);
    const env = {
      COMMUNICATION_MODE: "restricted_test", COMMUNICATION_DIRECT_DISPATCH: "enabled", COMMUNICATION_DISPATCH_SECRET: "correct-secret",
      SMTP2GO_API_KEY: "provider-key", SMTP2GO_EMAIL_FROM: "monitor@threadline.com.au", COMMUNICATION_ALLOWLIST: "synthetic@example.com",
    };
    const body = { idempotencyKey: "event-12345", templateKey: "measurement_request", channel: "email", recipient: "synthetic@example.com", subject: "Questionnaire ready", html: "<p>Open securely</p>", text: "A questionnaire is ready." };
    const result = await handleCommunicationDispatch(new Request("https://monitor.example/api/communications/dispatch", { method: "POST", headers: { "X-Threadline-Dispatch-Key": "correct-secret", "Content-Type": "application/json" }, body: JSON.stringify(body) }), env);
    expect(result.status).toBe(202);
    await expect(result.json()).resolves.toMatchObject({ status: "provider_accepted", providerReference: "email-1" });
    expect(provider).toHaveBeenCalledWith("https://au-api.smtp2go.com/v3/email/send", expect.objectContaining({ method: "POST" }));
  });

  it("requires authenticated administration for queue processing", async () => {
    const env = { COMMUNICATION_MODE: "restricted_test", SUPABASE_URL: "https://project.supabase.co", SUPABASE_ANON_KEY: "anon", SMTP2GO_API_KEY: "provider" };
    expect((await handleCommunicationProcess(new Request("https://monitor.example/api/communications/process"), env)).status).toBe(405);
    const response = await handleCommunicationProcess(new Request("https://monitor.example/api/communications/process", { method: "POST" }), env);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ code: "application_authentication_required" });
  });

  it("processes a claimed synthetic queue event with bounded batch size and records the result", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url.endsWith("/claim_communication_events")) return Response.json([{
        id: "event-1", template_key: "measurement_request", template_version: 1, channel: "email", idempotency_key: "event-12345",
        template_snapshot: { subject: "Questionnaire ready", body: "Open {{action_url}}", html: "<p>Open {{action_url}}</p>" }, safe_payload: { action_url: "/" }, recipient_user_id: "user-1", optional_message: true,
      }]);
      if (url.endsWith("/resolve_communication_recipient")) return Response.json({ recipient: "synthetic@example.com", mask: "sy***@example.com", contactId: "contact-1", channel: "email" });
      if (url.includes("smtp2go.com")) return Response.json({ request_id: "provider-request", data: { email_id: "email-2", failed: 0 } });
      if (url.endsWith("/record_communication_dispatch_result")) {
        expect(JSON.parse(String(init?.body))).toMatchObject({ p_event_id: "event-1", p_accepted: true, p_provider_reference: "email-2" });
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected URL ${url}`);
    }));
    const env = {
      COMMUNICATION_MODE: "restricted_test", SUPABASE_URL: "https://project.supabase.co", SUPABASE_ANON_KEY: "anon", SMTP2GO_API_KEY: "provider",
      SMTP2GO_EMAIL_FROM: "monitor@threadline.com.au", COMMUNICATION_ALLOWLIST: "synthetic@example.com", APPLICATION_ORIGIN: "https://monitor.threadline.com.au",
    };
    const response = await handleCommunicationProcess(new Request("https://monitor.example/api/communications/process", { method: "POST", headers: { Authorization: "Bearer synthetic-admin-token", "Content-Type": "application/json" }, body: JSON.stringify({ limit: 999 }) }), env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ claimed: 1, accepted: 1, failed: 0, mode: "restricted_test" });
    expect(calls).toHaveLength(4);
  });

  it("fails closed when no verified account-bound recipient is available", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.endsWith("/claim_communication_events")) return Response.json([{
        id: "event-2", template_key: "measurement_request", template_version: 1, channel: "sms", idempotency_key: "event-23456",
        template_snapshot: { body: "A questionnaire is ready." }, safe_payload: {}, recipient_user_id: "user-2", optional_message: true,
      }]);
      if (url.endsWith("/resolve_communication_recipient")) return Response.json({ message: "verified delivery contact required" }, { status: 403 });
      if (url.endsWith("/record_communication_dispatch_result")) return new Response(null, { status: 204 });
      throw new Error("Provider must not be called without a verified recipient");
    }));
    const response = await handleCommunicationProcess(new Request("https://monitor.example/api/communications/process", { method: "POST", headers: { Authorization: "Bearer synthetic-admin-token" } }), {
      COMMUNICATION_MODE: "restricted_test", SUPABASE_URL: "https://project.supabase.co", SUPABASE_ANON_KEY: "anon", SMTP2GO_API_KEY: "provider", COMMUNICATION_ALLOWLIST: "",
    });
    await expect(response.json()).resolves.toMatchObject({ claimed: 1, accepted: 0, failed: 1 });
  });
});
