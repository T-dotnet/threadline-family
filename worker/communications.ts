import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { formatCommunicationDate, isGsm7 } from "../src/domain/communications";
import { renderEmailDocument, type EmailAudience } from "../src/domain/email-layout";

export interface CommunicationEnv {
  COMMUNICATION_MODE?: string;
  COMMUNICATION_DIRECT_DISPATCH?: string;
  COMMUNICATION_DISPATCH_SECRET?: string;
  COMMUNICATION_ALLOWLIST?: string;
  SMTP2GO_API_KEY?: string;
  SMTP2GO_EMAIL_FROM?: string;
  SMTP2GO_SMS_SENDER?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  APPLICATION_ORIGIN?: string;
}

export interface DispatchRequest {
  idempotencyKey: string;
  templateKey: string;
  channel: "email" | "sms";
  recipient: string;
  subject?: string;
  html?: string;
  text: string;
}

interface ClaimedEvent {
  id: string;
  template_key: string;
  template_version: number;
  channel: "email" | "sms";
  idempotency_key: string;
  template_snapshot: { subject?: string; body?: string; html?: string; contentPolicy?: Record<string, unknown> };
  safe_payload: Record<string, unknown>;
  recipient_user_id: string | null;
  optional_message: boolean;
}

interface ResolvedRecipient { recipient: string; mask: string; contactId: string; channel: "email" | "sms" }

const emailTemplates = new Set([
  "clinician_registration", "email_verification", "clinician_access_request", "clinician_account_approved",
  "clinician_account_rejected", "clinician_account_suspended", "family_registration", "family_invitation",
  "care_team_invitation", "account_closure_requested",
  "teacher_questionnaire_invitation", "child_participation_invitation", "measurement_request",
  "measurement_reminder_upcoming", "measurement_reminder_overdue", "clinical_review_reminder",
  "family_summary_available", "clinical_report_available", "password_recovery", "account_security_notice",
]);
const smsTemplates = new Set([
  "family_invitation", "teacher_questionnaire_invitation", "measurement_request", "measurement_reminder_upcoming",
  "measurement_reminder_overdue", "clinical_review_reminder", "family_summary_available", "account_security_notice",
]);
const prohibitedClinicalTerms = /\b(diagnos(?:is|ed)|medication|methylphenidate|score|clinical findings|treatment plan)\b/i;

export async function handleCommunicationDispatch(request: Request, env: CommunicationEnv): Promise<Response> {
  if (request.method !== "POST") return response({ code: "method_not_allowed" }, 405);
  if (env.COMMUNICATION_MODE !== "restricted_test") return response({ code: "external_delivery_disabled" }, 503);
  if (env.COMMUNICATION_DIRECT_DISPATCH !== "enabled") return response({ code: "direct_dispatch_disabled" }, 503);
  if (!env.COMMUNICATION_DISPATCH_SECRET || !validSecret(request.headers.get("X-Threadline-Dispatch-Key") ?? "", env.COMMUNICATION_DISPATCH_SECRET)) return response({ code: "forbidden" }, 403);
  if (!env.SMTP2GO_API_KEY) return response({ code: "provider_not_configured" }, 503);
  let input: DispatchRequest;
  try { input = await request.json() as DispatchRequest; } catch { return response({ code: "invalid_json" }, 400); }
  const validation = validateDispatch(input, env);
  if (validation) return response({ code: validation }, 400);
  return sendToProvider(input, env);
}

export async function handleCommunicationProcess(request: Request, env: CommunicationEnv): Promise<Response> {
  if (request.method !== "POST") return response({ code: "method_not_allowed" }, 405);
  if (env.COMMUNICATION_MODE !== "restricted_test") return response({ code: "external_delivery_disabled" }, 503);
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.SMTP2GO_API_KEY) return response({ code: "provider_not_configured" }, 503);
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return response({ code: "application_authentication_required" }, 401);
  const requested = await request.json().catch(() => ({})) as { limit?: number };
  const limit = Math.max(1, Math.min(30, Math.floor(Number(requested.limit) || 10)));
  const claimedResponse = await supabaseRpc(env, authorization, "claim_communication_events", { p_limit: limit });
  if (!claimedResponse.ok) return response({ code: claimedResponse.status === 401 || claimedResponse.status === 403 ? "administrator_access_required" : "queue_claim_failed" }, claimedResponse.status === 401 || claimedResponse.status === 403 ? 403 : 502);
  const events = await claimedResponse.json() as ClaimedEvent[];
  let accepted = 0; let failed = 0;
  for (const event of events) {
    const resolved = await resolveRecipient(env, authorization, event.id);
    if (!resolved) {
      await recordResult(env, authorization, event.id, false, "", "verified_recipient_unavailable"); failed += 1; continue;
    }
    const input = renderClaimedEvent(event, resolved.recipient, env.APPLICATION_ORIGIN ?? "https://monitor.threadline.com.au", env.COMMUNICATION_MODE ?? "restricted_test");
    const validation = validateDispatch(input, env, false);
    if (validation) {
      await recordResult(env, authorization, event.id, false, "", validation); failed += 1; continue;
    }
    try {
      const providerResponse = await sendToProvider(input, env);
      const result = await providerResponse.json() as { status?: string; providerReference?: string; code?: string };
      const providerAccepted = providerResponse.status === 202 && result.status === "provider_accepted";
      await recordResult(env, authorization, event.id, providerAccepted, result.providerReference ?? "", providerAccepted ? "" : result.code ?? "provider_rejected");
      if (providerAccepted) accepted += 1; else failed += 1;
    } catch {
      await recordResult(env, authorization, event.id, false, "", "provider_request_failed"); failed += 1;
    }
  }
  return response({ claimed: events.length, accepted, failed, mode: "restricted_test" }, 200);
}

export async function handleDeliveryContactVerification(request: Request, env: CommunicationEnv): Promise<Response> {
  if (request.method !== "POST") return response({ code: "method_not_allowed" }, 405);
  if (env.COMMUNICATION_MODE !== "restricted_test") return response({ code: "external_delivery_disabled" }, 503);
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.SMTP2GO_API_KEY) return response({ code: "provider_not_configured" }, 503);
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return response({ code: "application_authentication_required" }, 401);
  const body = await request.json().catch(() => ({})) as { channel?: string; destination?: string };
  if (body.channel !== "sms" || typeof body.destination !== "string") return response({ code: "invalid_contact" }, 400);
  const code = String(randomInt(100000, 1000000));
  const started = await supabaseRpc(env, authorization, "begin_delivery_contact_verification", { p_channel: "sms", p_destination: body.destination, p_code: code });
  if (!started.ok) return response({ code: started.status === 401 || started.status === 403 ? "contact_verification_not_authorised" : "contact_verification_unavailable" }, started.status === 401 || started.status === 403 ? 403 : 429);
  const contact = await started.json() as { contactId?: string; destinationMask?: string; expiresAt?: string };
  const input: DispatchRequest = {
    idempotencyKey: `contact-verification:${contact.contactId ?? "unknown"}:${Date.now()}`,
    templateKey: "account_security_notice",
    channel: "sms",
    recipient: body.destination,
    text: `Threadline verification code: ${code}. It expires in 10 minutes. Do not share this code.`,
  };
  const validation = validateDispatch(input, env, false);
  if (validation) return response({ code: validation }, 400);
  const providerResponse = await sendToProvider(input, env);
  const providerBody = await providerResponse.clone().json().catch(() => ({})) as { status?: string; providerReference?: string; code?: string; providerDetail?: string };
  const accepted = providerResponse.status === 202 && providerBody.status === "provider_accepted";
  if (contact.contactId) await supabaseRpc(env, authorization, "record_delivery_contact_verification_result", { p_contact_id: contact.contactId, p_accepted: accepted });
  if (!accepted) return response({ code: providerBody.code ?? "provider_rejected", providerDetail: providerBody.providerDetail ?? "provider_rejected" }, 502);
  return response({ status: "verification_sent", destinationMask: contact.destinationMask ?? "", expiresAt: contact.expiresAt ?? "", providerReferenceRecorded: Boolean(providerBody.providerReference) }, 202);
}

export async function runScheduledCommunications(env: CommunicationEnv): Promise<void> {
  if (env.COMMUNICATION_MODE !== "restricted_test" || !env.SUPABASE_SERVICE_ROLE_KEY || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return;
  const authorization = `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`;
  const scheduled = await supabaseRpc(env, authorization, "service_schedule_due_communications", { p_as_of: new Date().toISOString().slice(0, 10) });
  if (!scheduled.ok) throw new Error("communication_schedule_failed");
  const internalRequest = new Request("https://communications.internal/process", { method: "POST", headers: { Authorization: authorization, "Content-Type": "application/json" }, body: JSON.stringify({ limit: 30 }) });
  const processed = await handleCommunicationProcess(internalRequest, env);
  if (!processed.ok) throw new Error("communication_process_failed");
}

async function sendToProvider(input: DispatchRequest, env: CommunicationEnv): Promise<Response> {
  const endpoint = input.channel === "email" ? "https://au-api.smtp2go.com/v3/email/send" : "https://au-api.smtp2go.com/v3/sms/send";
  const payload = input.channel === "email"
    ? { sender: env.SMTP2GO_EMAIL_FROM, to: [input.recipient], subject: input.subject, html_body: input.html, text_body: input.text, custom_headers: [{ header: "X-Threadline-Idempotency-Key", value: input.idempotencyKey }], fastaccept: true }
    : { destination: [input.recipient], sender: env.SMTP2GO_SMS_SENDER ?? "", content: input.text };
  const provider = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json", "X-Smtp2go-Api-Key": env.SMTP2GO_API_KEY ?? "" }, body: JSON.stringify(payload) });
  const body = await provider.json().catch(() => ({}));
  if (!provider.ok) return response({ code: "provider_rejected", status: provider.status, providerDetail: safeProviderDetail(body) }, 502);
  const data = body && typeof body === "object" && "data" in body ? (body as { data?: Record<string, unknown> }).data ?? {} : {};
  if (typeof data.failed === "number" && data.failed > 0) return response({ code: "provider_rejected", requestId: (body as any).request_id ?? "", providerDetail: safeProviderDetail(body) }, 502);
  return response({ status: "provider_accepted", providerReference: data.email_id ?? data.sms_id ?? (body as any).request_id ?? "" }, 202);
}

export function validateDispatch(input: DispatchRequest, env: CommunicationEnv, enforceAllowlist = true): string | null {
  if (!input || !["email", "sms"].includes(input.channel)) return "invalid_channel";
  if (!input.idempotencyKey || input.idempotencyKey.length < 8) return "invalid_idempotency_key";
  if (!(input.channel === "email" ? emailTemplates : smsTemplates).has(input.templateKey)) return "template_not_allowed";
  const allowlist = new Set((env.COMMUNICATION_ALLOWLIST ?? "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean));
  if (enforceAllowlist && !allowlist.has(input.recipient.trim().toLowerCase())) return "recipient_not_allowlisted";
  if (!input.text || prohibitedClinicalTerms.test(input.text) || prohibitedClinicalTerms.test(input.subject ?? "")) return "sensitive_content_rejected";
  if (input.channel === "sms" && input.text.length > 160) return "sms_exceeds_one_unit";
  if (input.channel === "sms" && !isGsm7(input.text)) return "sms_not_gsm7";
  if (input.channel === "email" && (!env.SMTP2GO_EMAIL_FROM || !input.subject || !input.html)) return "email_configuration_incomplete";
  return null;
}

function validSecret(supplied: string, expected: string): boolean {
  const suppliedHash = createHash("sha256").update(supplied).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(suppliedHash, expectedHash);
}

function response(body: Record<string, unknown>, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function renderClaimedEvent(event: ClaimedEvent, recipient: string, origin: string, mode: string): DispatchRequest {
  const values = Object.fromEntries(Object.entries(event.safe_payload ?? {}).map(([key, value]) => {
    const stringValue = String(value ?? "");
    return [key, key === "due_date" || key === "review_date" ? formatCommunicationDate(stringValue, event.channel) : stringValue];
  }));
  values.action_url = absoluteActionUrl(values.action_url, origin);
  const subject = interpolate(event.template_snapshot.subject ?? "Threadline notification", values);
  const text = interpolate(event.template_snapshot.body ?? "", values);
  const body = interpolate(event.template_snapshot.html ?? `<p>${escapeHtml(text).replaceAll("\n", "<br>")}</p>`, values, true);
  const contentPolicy = event.template_snapshot.contentPolicy ?? {};
  const preheader = interpolate(String(contentPolicy.preheader ?? "Threadline notification"), values);
  return {
    idempotencyKey: event.idempotency_key,
    templateKey: event.template_key,
    channel: event.channel,
    recipient,
    subject,
    text,
    html: event.channel === "email" ? renderEmailDocument({
      content: body,
      preheader,
      audience: audienceValue(contentPolicy.audience),
      optional: event.optional_message,
      evaluation: mode !== "production",
      includeSafety: contentPolicy.safety_message === true,
      assetOrigin: origin,
    }) : "",
  };
}

function interpolate(template: string, values: Record<string, string>, html = false): string {
  return template.replace(/\{\{([a-z_]+)\}\}/g, (_match, key: string) => html ? escapeHtml(values[key] ?? "") : values[key] ?? "");
}

function audienceValue(value: unknown): EmailAudience {
  return value === "family" || value === "clinician" || value === "teacher" || value === "child" || value === "account" ? value : "account";
}

function escapeHtml(value: string): string { return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"); }
function safeProviderDetail(value: unknown): string {
  if (!value || typeof value !== "object") return "provider_error";
  const candidate = (value as any).data?.error ?? (value as any).data?.errors ?? (value as any).error ?? (value as any).message ?? "provider_error";
  return String(Array.isArray(candidate) ? candidate.join("; ") : candidate).replace(/[\r\n]+/g, " ").slice(0, 240);
}
function absoluteActionUrl(value: string | undefined, origin: string): string { try { return new URL(value || "/", origin).toString(); } catch { return `${origin}/`; } }
function testRecipient(value: string, channel: "email" | "sms"): string {
  return value.split(",").map((item) => item.trim()).find((item) => channel === "email" ? /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(item) : /^\+[1-9]\d{7,14}$/.test(item)) ?? "";
}

async function resolveRecipient(env: CommunicationEnv, authorization: string, eventId: string): Promise<ResolvedRecipient | null> {
  const result = await supabaseRpc(env, authorization, "resolve_communication_recipient", { p_event_id: eventId });
  if (!result.ok) return null;
  const body = await result.json().catch(() => null) as ResolvedRecipient | null;
  if (!body || !body.recipient || !body.contactId || !["email","sms"].includes(body.channel)) return null;
  return body;
}

function supabaseRpc(env: CommunicationEnv, authorization: string, functionName: string, body: Record<string, unknown>): Promise<Response> {
  return fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${functionName}`, { method: "POST", headers: { apikey: env.SUPABASE_ANON_KEY ?? "", Authorization: authorization, "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function recordResult(env: CommunicationEnv, authorization: string, eventId: string, accepted: boolean, providerReference: string, failureCode: string): Promise<void> {
  const result = await supabaseRpc(env, authorization, "record_communication_dispatch_result", { p_event_id: eventId, p_accepted: accepted, p_provider_reference: providerReference, p_failure_code: failureCode });
  if (!result.ok) throw new Error("communication_result_record_failed");
}
