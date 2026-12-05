// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(new URL("../supabase/migrations/20261126002600_phase74_legal_privacy_consent.sql", import.meta.url), "utf8");
const immutableAcceptanceMigration = readFileSync(new URL("../supabase/migrations/20261126002700_phase74_immutable_policy_acceptance.sql", import.meta.url), "utf8");
const policies = readFileSync(new URL("../src/legal/policies.ts", import.meta.url), "utf8");
const instrumentAudit = readFileSync(new URL("../docs/governance/INSTRUMENT_PROVENANCE_AND_LICENSING_AUDIT.md", import.meta.url), "utf8");

describe("Phase 7.4 legal, privacy and consent foundations", () => {
  it("requires versioned, applicable and auditable policy acceptance", () => {
    expect(migration).toContain("demonstration_draft");
    expect(migration).toContain("required_for_access");
    expect(migration).toContain("document_snapshot");
    expect(migration).toContain("policy_version_accepted");
    expect(migration).toContain("material_change");
    expect(migration).toContain("reacceptance_required");
    expect(immutableAcceptanceMigration).toContain("on conflict(policy_document_id,user_id) do nothing");
    expect(immutableAcceptanceMigration).not.toContain("do update set");
  });

  it("keeps consent purpose-specific, append-only and patient-scoped", () => {
    expect(migration).toContain("create table public.consent_events");
    expect(migration).toContain("purpose text not null");
    expect(migration).toContain("supersedes_id");
    expect(migration).toContain("private.can_access_patient(patient_id)");
    expect(migration).not.toContain("delete from public.consent_events");
    expect(migration).toContain("consent_event_recorded");
  });

  it("separates professional verification from account approval", () => {
    expect(migration).toContain("professional_verification_reviews");
    expect(migration).toContain("account_access_approval_changed',false");
    expect(migration).toContain("manual_check_pending");
  });

  it("keeps demonstration service boundaries visible", () => {
    expect(policies).toContain("not clinically approved");
    expect(policies).toContain("must not be used for diagnosis");
    expect(policies).toContain("real patient information");
    expect(policies).toContain("Administrative approval does not verify professional registration");
  });

  it("records the rights status of all target instrument families", () => {
    for (const family of ["SWAN", "SNAP-5", "RCADS-25", "SDQ", "WFIRS-P", "CGI", "Pittsburgh", "Threadline tolerability"]) expect(instrumentAudit).toContain(family);
    expect(instrumentAudit).toContain("No NovoPsych-derived application content was found");
    expect(instrumentAudit).toContain("Vanderbilt remains excluded");
  });
});
