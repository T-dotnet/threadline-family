import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/20261127001200_goal_b_family_clinician_experience.sql"), "utf8");

describe("Goal B governed family and clinician foundations", () => {
  it("keeps structured communication patient-scoped, bounded and audited", () => {
    expect(migration).toContain("create table public.care_communication_threads");
    expect(migration).toContain("private.can_access_patient(patient_id)");
    expect(migration).toContain("care_communication_created");
    expect(migration).toContain("not emergency messaging, triage or continuously monitored care");
  });

  it("governs resources by source, version, review and sharing permission", () => {
    for (const field of ["resource_key", "version integer", "authoritative_source", "authoritative_url", "applicability", "sharing_permission", "review_status", "review_due_on"]) expect(migration).toContain(field);
    expect(migration).toContain("clinical_resource_shared");
    expect(migration).toContain("link_only");
  });

  it("uses controlled report templates and immutable approval architecture", () => {
    expect(migration).toContain("create table public.report_templates");
    for (const type of ["discharge_summary", "school_monitoring_summary", "diagnostic_background_summary", "primary_care_update"]) expect(migration).toContain(type);
    expect(migration).toContain("prepare_additional_review_report");
    expect(migration).not.toContain("questionnaire authoring");
  });

  it("records completion help without changing approved questionnaire wording", () => {
    expect(migration).toContain("completion mode is required");
    expect(migration).toContain("responses_entered_by");
    expect(migration).toContain("approved questionnaire wording must remain unchanged");
    expect(migration).toContain("child collection is not enabled pending specialist approval");
  });

  it("keeps reusable review workflows provisional and versioned", () => {
    expect(migration).toContain("focused_follow_up");
    expect(migration).toContain("applicable_review_types");
    expect(migration).toContain("clinical_approval','provisional'");
  });
});
