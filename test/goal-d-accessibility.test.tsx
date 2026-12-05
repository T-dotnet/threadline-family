import axe from "axe-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialDemoState } from "../src/data/fixtures";

const hook: any = {
  state: {
    ...initialDemoState,
    practices: [{ id: "membership-1", practiceId: "practice-1", practiceName: "Synthetic Practice", clinicianId: "clinician-1", clinicianName: "Synthetic Clinician", role: "owner", status: "active", organisationStatus: "active", configuration: { defaultTimezone: "Australia/Sydney" } }],
    pendingClinicians: [{ id: "clinician-1", displayName: "Synthetic Clinician", role: "clinician", status: "approved" }],
    platformOperations: {
      organisationInvitations: [],
      sessions: [{ sessionId: "session-synthetic", userId: "clinician-1", deviceLabel: "Monitor web application", createdAt: "2026-11-27T08:00:00Z", lastSeenAt: "2026-11-27T09:00:00Z", revokedAt: null }],
      metrics: [{ eventKey: "measurement.complete", completedCount: 4, failedCount: 1, medianDurationMs: 1200, lastSeenAt: "2026-11-27T09:00:00Z" }],
      health: [{ id: "health-1", component: "database", status: "healthy", checkKind: "isolated_local", safeDetail: { migrationCount: 44 }, checkedAt: "2026-11-27T09:00:00Z" }],
      supportRequests: [],
      governanceConfiguration: { retentionMode: "configured_no_automatic_deletion", retentionRules: {}, processorLocations: [{ component: "Supabase database", configuredRegion: "Sydney, Australia", assurance: "Provider configuration requires contract review" }], automaticDeletionEnabled: false, updatedAt: "2026-11-27T09:00:00Z" },
      entitlements: [],
      identityProviders: [{ id: "oidc-1", providerKey: "standards_oidc", displayName: "Standards-compatible OpenID Connect", status: "disabled", pkceRequired: true, secretStorageStatus: "external_secret_required", lastValidatedAt: null }],
      incidents: [], availabilityAlerts: [], recoveryVerifications: [], correctionRequests: [],
    },
  },
  user: { id: "admin-1", displayName: "Synthetic Administrator", role: "admin", status: "active" },
  inviteOrganisationMember: vi.fn(), setOrganisationMembership: vi.fn(), offboardOrganisation: vi.fn(), updateSupportRequest: vi.fn(), setPlatformEntitlement: vi.fn(),
};

vi.mock("../src/app/use-demo", () => ({ useDemo: () => hook }));
import { PlatformOperationsPanel } from "../src/app/PlatformOperationsPanel";

describe("Goal D accessibility", () => {
  it("provides named landmarks, tables, controls and no detectable serious accessibility violations", async () => {
    const { container } = render(<PlatformOperationsPanel />);
    expect(screen.getByRole("heading", { name: "Platform operations" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Operational event completion and failure counts" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Invite member" })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Processing locations and limitations"));
    expect(screen.getByText(/Australian database configuration does not establish/)).toBeVisible();
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.filter((item) => ["critical", "serious"].includes(item.impact ?? ""))).toEqual([]);
  });
});
