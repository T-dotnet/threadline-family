import { describe, expect, it, vi } from "vitest";
import { entitlementAllows, oidcProviderConfigurationSchema, safeHealthSnapshot, summariseOperationalEvents, validateOperationalEvent, validateRetentionConfiguration } from "../src/domain/platform-operations";
import { buildPublicRuntimeHealth, buildRuntimeHealth } from "../worker/health";

describe("Goal D platform operations", () => {
  it("validates a standards-compatible OIDC configuration with HTTPS, discovery and PKCE", () => {
    expect(oidcProviderConfigurationSchema.parse({
      providerKey: "synthetic_oidc",
      displayName: "Synthetic identity provider",
      issuerUrl: "https://identity.example.test",
      discoveryUrl: "https://identity.example.test/.well-known/openid-configuration",
      clientId: "monitor-synthetic",
      requestedScopes: ["openid", "profile", "email"],
      pkceRequired: true,
    }).providerKey).toBe("synthetic_oidc");
    expect(() => oidcProviderConfigurationSchema.parse({ providerKey: "oidc", displayName: "OIDC", issuerUrl: "http://identity.example.test", discoveryUrl: "http://identity.example.test/.well-known/openid-configuration", clientId: "monitor", requestedScopes: ["profile"], pkceRequired: true })).toThrow();
  });

  it("rejects identifiable or clinical analytics dimensions", () => {
    expect(() => validateOperationalEvent({ eventKey: "measurement.complete", actorRole: "family", outcome: "completed", occurredAt: "2026-11-27T10:00:00Z", dimensions: { patient_id: "synthetic" } })).toThrow("prohibited");
    expect(validateOperationalEvent({ eventKey: "measurement.complete", actorRole: "family", outcome: "completed", durationMs: 1200, occurredAt: "2026-11-27T10:00:00Z", dimensions: { instrumentFamily: "interim_swan" } }).durationMs).toBe(1200);
  });

  it("calculates operational completion without clinical interpretation", () => {
    const summary = summariseOperationalEvents([
      { eventKey: "review.workflow", actorRole: "clinician", outcome: "completed", durationMs: 1000, occurredAt: "2026-11-27T10:00:00Z" },
      { eventKey: "review.workflow", actorRole: "clinician", outcome: "failed", durationMs: 3000, occurredAt: "2026-11-27T11:00:00Z" },
      { eventKey: "review.workflow", actorRole: "clinician", outcome: "completed", durationMs: 2000, occurredAt: "2026-11-27T12:00:00Z" },
    ]);
    expect(summary[0]).toMatchObject({ completed: 2, failed: 1, completionRate: 66.7, medianDurationMs: 2000 });
  });

  it("keeps payment collection and automatic deletion disabled", () => {
    expect(entitlementAllows({ status: "evaluation", featureKeys: ["core_monitoring"], startsAt: "2026-11-01T00:00:00Z", endsAt: "2026-12-01T00:00:00Z", paymentCollectionEnabled: false }, "core_monitoring", new Date("2026-11-27T00:00:00Z"))).toBe(true);
    expect(validateRetentionConfiguration({ retentionMode: "configured_no_automatic_deletion", automaticDeletionEnabled: false, rules: {} }).automaticDeletionEnabled).toBe(false);
  });

  it("produces safe health states without secrets", () => {
    expect(safeHealthSnapshot([{ component: "database", status: "healthy", checkedAt: "2026-11-27T10:00:00Z", safeDetail: { migrationCount: 44 } }]).status).toBe("healthy");
    expect(() => safeHealthSnapshot([{ component: "database", status: "healthy", checkedAt: "2026-11-27T10:00:00Z", safeDetail: { token: "not-allowed" } }])).toThrow("Sensitive");
  });

  it("reports runtime configuration without exposing configuration values", () => {
    const health = buildRuntimeHealth({ demoAccessEnabled: "true", demoPassword: "present", demoSessionSecret: "present", demoAccessVersion: "v1", demoSessionHours: "12", supabaseUrl: "https://synthetic.supabase.co", supabaseAnonKey: "present" });
    expect(health.status).toBe("ok");
    expect(JSON.stringify(health)).not.toContain("synthetic.supabase.co");
    expect(health.checks.externalDelivery).toBe(false);
  });

  it("reports public application health only when runtime and database are reachable", async () => {
    const input = { demoAccessEnabled: "true", demoPassword: "present", demoSessionSecret: "present", demoAccessVersion: "v1", demoSessionHours: "12", supabaseUrl: "https://synthetic.supabase.co", supabaseAnonKey: "present" };
    const healthy = await buildPublicRuntimeHealth(input, vi.fn().mockResolvedValue(new Response("true", { status: 200, headers: { "Content-Type": "application/json" } })) as typeof fetch);
    expect(healthy).toEqual({ status: "ok", service: "threadline-monitor", checks: { runtimeConfiguration: true, databaseReachable: true, dataMode: "synthetic-only" } });
    const unavailable = await buildPublicRuntimeHealth(input, vi.fn().mockResolvedValue(new Response("", { status: 503 })) as typeof fetch);
    expect(unavailable.status).toBe("unavailable");
    expect(JSON.stringify(unavailable)).not.toContain("present");
  });
});
