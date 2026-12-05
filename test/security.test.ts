// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import worker from "../worker/index";

const migration = readFileSync(new URL("../supabase/migrations/20261126000100_phase1_foundation.sql", import.meta.url), "utf8");
const governanceMigration = readFileSync(new URL("../supabase/migrations/20261126000300_phase21_instrument_governance.sql", import.meta.url), "utf8");
const collectionMigration = readFileSync(new URL("../supabase/migrations/20261126000400_phase3_collection.sql", import.meta.url), "utf8");
const evidenceMigration = readFileSync(new URL("../supabase/migrations/20261126001200_phase52_evidence_library.sql", import.meta.url), "utf8");

describe("Phase 1 security foundations", () => {
  it("keeps practice membership out of patient access", () => {
    const helper = migration.slice(migration.indexOf("create function private.can_access_patient"), migration.indexOf("create function private.can_manage_care_team"));
    expect(helper).toContain("guardian_relationships");
    expect(helper).toContain("care_relationships");
    expect(helper).not.toContain("practice_memberships");
  });

  it("defines approval states, audit transitions and RLS", () => {
    expect(migration).toContain("'pending', 'approved', 'rejected', 'suspended'");
    expect(migration).toContain("clinician_status_changed");
    expect(migration).toContain("alter table public.patients enable row level security");
    expect(migration).toContain("revoke all on all tables in schema public from anon");
  });

  it("serves crawler denial without opening the demonstrator", async () => {
    const response = await worker.fetch(new Request("https://monitor.threadline.com.au/robots.txt"), {} as never);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Disallow: /");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("fails closed when the private gate is not configured", async () => {
    const response = await worker.fetch(new Request("https://monitor.threadline.com.au/"), {} as never);
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("keeps instrument governance administrative and code-controlled", () => {
    expect(governanceMigration).toContain("instrument_catalogue_admin_read");
    expect(governanceMigration).toContain("instrument_licensing_admin_read");
    expect(governanceMigration).toContain("private.is_admin()");
    expect(governanceMigration).toContain("administrator access required");
    expect(governanceMigration).not.toContain("vanderbilt");
    expect(governanceMigration).not.toContain("create function public.create_instrument_definition");
  });

  it("keeps account-free collection token-scoped and table-private", () => {
    expect(collectionMigration).toContain("extensions.gen_random_bytes(32)");
    expect(collectionMigration).toContain("extensions.digest(p_token, 'sha256')");
    expect(collectionMigration).toContain("revoke all on public.collection_invitations from authenticated");
    expect(collectionMigration).toContain("revoke all on public.measurement_profiles");
    expect(collectionMigration).toContain("to anon, authenticated");
    expect(collectionMigration).toContain("session_row.invitation_id is not null");
    expect(collectionMigration).toContain("open session belongs to another contributor");
  });

  it("audits collection lifecycle changes and prevents duplicate active requests", () => {
    expect(collectionMigration).toContain("no_duplicate_active_measurement_request");
    expect(collectionMigration).toContain("one_open_invitation_per_request");
    expect(collectionMigration).toContain("measurement_plan_status_changed");
    expect(collectionMigration).toContain("measurement_request_cancelled");
    expect(collectionMigration).toContain("synthetic_reminder_recorded");
  });

  it("governs evidence changes through administrative audited functions", () => {
    expect(evidenceMigration).toContain("alter table public.evidence_references enable row level security");
    expect(evidenceMigration).toContain("if not private.is_admin()");
    expect(evidenceMigration).toContain("evidence_mapping_upserted");
    expect(evidenceMigration).toContain("contextual_explanation_upserted");
    expect(evidenceMigration).toContain("evidence_suggestion_triaged");
    expect(evidenceMigration).toContain("draft_review_report_edited");
    expect(evidenceMigration).toContain("evidence_snapshot");
  });
});
