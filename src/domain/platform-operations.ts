import { z } from "zod";

const forbiddenDimensionKeys = new Set(["patient_id", "patientId", "email", "name", "response", "clinical_content", "free_text"]);

export const oidcProviderConfigurationSchema = z.object({
  providerKey: z.string().regex(/^[a-z0-9][a-z0-9_-]{2,63}$/),
  displayName: z.string().trim().min(1).max(120),
  issuerUrl: z.string().url().refine((value) => value.startsWith("https://"), "OIDC issuer must use HTTPS"),
  discoveryUrl: z.string().url().refine((value) => value.startsWith("https://"), "OIDC discovery must use HTTPS"),
  clientId: z.string().trim().min(1).max(240),
  requestedScopes: z.array(z.string().regex(/^[a-z][a-z0-9_.:/-]{1,79}$/)).min(1),
  pkceRequired: z.literal(true),
}).superRefine((value, context) => {
  if (!value.requestedScopes.includes("openid")) context.addIssue({ code: "custom", path: ["requestedScopes"], message: "OIDC requires the openid scope" });
  if (value.discoveryUrl !== `${value.issuerUrl.replace(/\/$/, "")}/.well-known/openid-configuration`) context.addIssue({ code: "custom", path: ["discoveryUrl"], message: "Discovery URL must belong to the issuer" });
});

export type OidcProviderConfiguration = z.infer<typeof oidcProviderConfigurationSchema>;

export interface OperationalEventInput {
  eventKey: string;
  actorRole: "clinician" | "family" | "admin" | "external" | "system";
  outcome: "started" | "completed" | "failed" | "cancelled" | "suppressed";
  durationMs?: number | null;
  dimensions?: Record<string, string | number | boolean>;
  occurredAt: string;
}

export function validateOperationalEvent(input: OperationalEventInput): OperationalEventInput {
  if (!/^[a-z0-9][a-z0-9_.-]{2,79}$/.test(input.eventKey)) throw new Error("Operational event key is invalid.");
  if (input.durationMs != null && (!Number.isInteger(input.durationMs) || input.durationMs < 0 || input.durationMs > 3_600_000)) throw new Error("Operational duration is invalid.");
  for (const key of Object.keys(input.dimensions ?? {})) if (forbiddenDimensionKeys.has(key)) throw new Error("Identifiable or clinical analytics dimensions are prohibited.");
  if (!Number.isFinite(Date.parse(input.occurredAt))) throw new Error("Operational event timestamp is invalid.");
  return input;
}

export interface OperationalMetricSummary {
  eventKey: string;
  completed: number;
  failed: number;
  completionRate: number | null;
  medianDurationMs: number | null;
  lastSeenAt: string;
}

export function summariseOperationalEvents(events: OperationalEventInput[]): OperationalMetricSummary[] {
  const grouped = new Map<string, OperationalEventInput[]>();
  for (const raw of events) {
    const event = validateOperationalEvent(raw);
    grouped.set(event.eventKey, [...(grouped.get(event.eventKey) ?? []), event]);
  }
  return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([eventKey, values]) => {
    const completed = values.filter(({ outcome }) => outcome === "completed").length;
    const failed = values.filter(({ outcome }) => outcome === "failed").length;
    const resolved = completed + failed;
    const durations = values.flatMap(({ durationMs }) => durationMs == null ? [] : [durationMs]).sort((a, b) => a - b);
    const middle = Math.floor(durations.length / 2);
    const medianDurationMs = durations.length === 0 ? null : durations.length % 2 ? durations[middle] : (durations[middle - 1] + durations[middle]) / 2;
    return {
      eventKey,
      completed,
      failed,
      completionRate: resolved === 0 ? null : Math.round((completed / resolved) * 1000) / 10,
      medianDurationMs,
      lastSeenAt: values.map(({ occurredAt }) => occurredAt).sort().at(-1)!,
    };
  });
}

export interface PlatformEntitlementInput {
  status: "evaluation" | "active" | "suspended" | "expired";
  featureKeys: string[];
  startsAt: string;
  endsAt?: string | null;
  paymentCollectionEnabled: false;
}

export function entitlementAllows(input: PlatformEntitlementInput, featureKey: string, at = new Date()): boolean {
  if (input.paymentCollectionEnabled !== false || !["evaluation", "active"].includes(input.status)) return false;
  const starts = Date.parse(input.startsAt);
  const ends = input.endsAt ? Date.parse(input.endsAt) : Number.POSITIVE_INFINITY;
  return Number.isFinite(starts) && at.getTime() >= starts && at.getTime() < ends && input.featureKeys.includes(featureKey);
}

export interface RetentionConfiguration {
  retentionMode: "configured_no_automatic_deletion";
  automaticDeletionEnabled: false;
  rules: Record<string, unknown>;
}

export function validateRetentionConfiguration(input: RetentionConfiguration): RetentionConfiguration {
  if (input.retentionMode !== "configured_no_automatic_deletion" || input.automaticDeletionEnabled !== false) throw new Error("Automatic retention deletion is not authorised.");
  return input;
}

export interface HealthCheckInput {
  component: "application" | "database" | "background_processing" | "communications" | "integrations" | "storage" | "configuration";
  status: "healthy" | "degraded" | "unavailable" | "not_configured" | "not_verified";
  checkedAt: string;
  safeDetail?: Record<string, unknown>;
}

export function safeHealthSnapshot(checks: HealthCheckInput[]) {
  const forbidden = ["secret", "token", "password", "credential", "connection_string"];
  const normalised = checks.map((check) => {
    if (!Number.isFinite(Date.parse(check.checkedAt))) throw new Error("Health check timestamp is invalid.");
    if (Object.keys(check.safeDetail ?? {}).some((key) => forbidden.includes(key))) throw new Error("Sensitive health detail is prohibited.");
    return check;
  });
  const status = normalised.some((item) => item.status === "unavailable") ? "unavailable" : normalised.some((item) => item.status === "degraded") ? "degraded" : normalised.every((item) => item.status === "healthy") ? "healthy" : "not_verified";
  return { status, checks: normalised } as const;
}

export const supportGuidance = {
  emergency: "Threadline Monitor is not an emergency service. Contact emergency services or the treating clinician when urgent help is required.",
  privacy: "Do not include patient names, questionnaire responses, or clinical details in a support request.",
  monitoring: "Support requests are reviewed during stated support hours and are not continuously monitored.",
} as const;
