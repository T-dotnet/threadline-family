import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20261202000100_mon015_report_design_v2.sql", "utf8");

describe("MON-015 report governance migration", () => {
  it("records purpose-specific school authority as append-only events", () => {
    expect(migration).toContain("create table public.report_sharing_authorisations");
    expect(migration).toContain("school_report_authorisation_recorded");
    expect(migration).toContain("school_report_authorisation_revoked");
    expect(migration).toContain("supersedes_id");
  });

  it("fails school approval when authority is absent, stale or broader than granted", () => {
    expect(migration).toContain("current purpose-specific school report authorisation is required");
    expect(migration).toContain("school recipient does not match the recorded authorisation");
    expect(migration).toContain("social functioning sharing is not authorised");
    expect(migration).toContain("perform private.validate_mon015_report(report_row)");
  });

  it("activates five distinct versioned report structures", () => {
    for (const key of ["clinical-review", "family-summary", "primary-care-update", "discharge-summary", "school-monitoring-summary"]) expect(migration).toContain(`('${key}'`);
  });
});
