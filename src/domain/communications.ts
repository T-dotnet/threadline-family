import type { CommunicationTemplate } from "./model";
import { renderEmailDocument, type EmailAudience } from "./email-layout";

export interface RenderedCommunication {
  subject: string;
  text: string;
  html: string;
}

const tokenPattern = /\{\{([a-z_]+)\}\}/g;
const disallowedPayloadKeys = new Set(["patient_name", "diagnosis", "medication", "measurement_score", "clinical_findings", "treatment"]);

export function renderCommunicationTemplate(
  template: CommunicationTemplate,
  values: Record<string, string>,
  options: { evaluation?: boolean; assetOrigin?: string; optional?: boolean } = {},
): RenderedCommunication {
  assertSafeCommunicationPayload(values);
  const formattedValues = formatCommunicationValues(values, template.channel);
  const subject = interpolate(template.subjectTemplate, formattedValues);
  const text = interpolate(template.bodyTemplate, formattedValues);
  const body = interpolate(template.htmlTemplate || `<p>${escapeHtml(text).replaceAll("\n", "<br>")}</p>`, formattedValues, true);
  if (template.channel === "sms" && text.length > 160) throw new Error("SMS template exceeds one 160-character unit.");
  if (template.channel === "sms" && !isGsm7(text)) throw new Error("SMS template contains characters outside GSM-7.");
  const preheader = interpolate(String(template.contentPolicy.preheader ?? "Threadline notification"), formattedValues);
  const audience = audienceValue(template.contentPolicy.audience);
  return {
    subject,
    text,
    html: template.channel === "email" ? renderEmailDocument({
      content: body,
      preheader,
      audience,
      optional: options.optional ?? !template.mandatory,
      evaluation: options.evaluation ?? true,
      includeSafety: template.contentPolicy.safety_message === true,
      assetOrigin: options.assetOrigin ?? "https://monitor.threadline.com.au",
    }) : "",
  };
}

export function assertSafeCommunicationPayload(values: Record<string, unknown>): void {
  for (const key of Object.keys(values)) if (disallowedPayloadKeys.has(key)) throw new Error(`Sensitive field is not permitted in a communication payload: ${key}`);
}

export function isProductionDeliveryLocked(settings: { productionDeliveryEnabled: boolean; environmentMode: string } | null): boolean {
  return !settings || !settings.productionDeliveryEnabled || settings.environmentMode !== "production";
}

function interpolate(template: string, values: Record<string, string>, html = false): string {
  return template.replace(tokenPattern, (_match, key: string) => {
    const value = values[key] ?? placeholder(key);
    return html ? escapeHtml(value) : value;
  });
}

function placeholder(key: string): string {
  if (key === "display_name") return "Alex";
  if (key === "due_date") return "15 December 2026";
  if (key === "review_date") return "22 December 2026";
  if (key === "action_url") return "https://monitor.threadline.com.au/";
  return "";
}

export function formatCommunicationDate(value: string, channel: "email" | "sms"): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(`${value}T00:00:00+11:00`);
  if (Number.isNaN(date.valueOf())) return value;
  return new Intl.DateTimeFormat("en-AU", channel === "sms"
    ? { weekday: "short", day: "numeric", month: "short", timeZone: "Australia/Sydney" }
    : { weekday: "long", day: "numeric", month: "long", timeZone: "Australia/Sydney" }).format(date);
}

export function isGsm7(value: string): boolean {
  return /^[A-Za-z0-9@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\\[~\]|€]*$/.test(value);
}

function formatCommunicationValues(values: Record<string, string>, channel: "email" | "sms"): Record<string, string> {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [
    key,
    key === "due_date" || key === "review_date" ? formatCommunicationDate(value, channel) : value,
  ]));
}

function audienceValue(value: unknown): EmailAudience {
  return value === "family" || value === "clinician" || value === "teacher" || value === "child" || value === "account" ? value : "account";
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
