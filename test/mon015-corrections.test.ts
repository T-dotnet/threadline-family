import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const growthMigration = readFileSync(resolve("supabase/migrations/20261201000300_mon015_fixture_growth_reconciliation.sql"), "utf8").toLowerCase();
const treatmentMigration = readFileSync(resolve("supabase/migrations/20261201000400_mon015_fixture_treatment_correction.sql"), "utf8").toLowerCase();
const fidelityMigration = readFileSync(resolve("supabase/migrations/20261202000200_mon015_report_fidelity_corrections.sql"), "utf8").toLowerCase();

describe("MON-015 governed synthetic fixture corrections", () => {
  it("preserves source rows through append-only correction links", () => {
    expect(growthMigration).toContain("create table if not exists public.longitudinal_record_corrections");
    expect(growthMigration).toContain("longitudinal_record_corrections_immutable");
    expect(growthMigration).toContain("originalrecordsunchanged");
    expect(growthMigration).not.toContain("disable trigger");
    expect(treatmentMigration).not.toContain("disable trigger");
    expect(fidelityMigration).toContain("originalrecordsunchanged");
    expect(fidelityMigration).toContain("mon015_report_fidelity_medication_corrected_append_only");
    expect(`${growthMigration}\n${treatmentMigration}\n${fidelityMigration}`).not.toMatch(/\b(update|delete from)\s+public\.(physical_health_measurements|medication_events)\b/);
  });

  it("exposes only supersession-aware records through security-invoker views", () => {
    expect(growthMigration).toContain("current_physical_health_measurements with (security_invoker=true)");
    expect(growthMigration).toContain("current_medication_events with (security_invoker=true)");
    expect(growthMigration).toContain("correction.original_record_id=measurement.id");
    expect(growthMigration).toContain("correction.original_record_id=event.id");
  });

  it("keeps centile interpretation descriptive and provisional", () => {
    expect(growthMigration).toContain("cdc-lms-linear-interp-v1");
    expect(growthMigration).toContain("provisional_not_approved");
    expect(growthMigration).toContain("no threshold or clinical interpretation");
  });
});
