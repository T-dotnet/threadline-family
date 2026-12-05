import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { runAvailabilityCheck } from "../worker/availability";

const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/20261128001100_goal_d4c_feature_closure.sql"), "utf8");

describe("Goal D4C feature closure", () => {
  it("preserves internal report identity while activating the new School Progress Summary title", () => {
    expect(migration).toContain("report_type='school_monitoring_summary'");
    expect(migration).toContain("'School Progress Summary'");
    expect(migration).toContain("select template_key,3,report_type");
    expect(migration).not.toContain("update public.review_reports");
  });

  it("records resource review and teacher school context with bounded authority and safe audit metadata", () => {
    expect(migration).toContain("complete_shared_clinical_resource");
    expect(migration).toContain("actor.role<>'family'");
    expect(migration).toContain("clinical_resource_completed");
    expect(migration).toContain("save_invited_teacher_school_supports");
    expect(migration).toContain("char_length(cleaned)>2000");
    expect(migration).toContain("'information_scope','clinician_only'");
    expect(migration).not.toContain("jsonb_build_object('supports',cleaned)");
  });

  it("opens, deduplicates and resolves synthetic availability alerts without patient data", () => {
    expect(migration).toContain("availability_alert_one_open_per_component");
    expect(migration).toContain("result_action:='deduplicated'");
    expect(migration).toContain("result_action:='resolved'");
    expect(migration).toContain("'contains_patient_data',false");
  });

  it("runs a safe scheduled availability check using synthetic alert recording", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    const result = await runAvailabilityCheck({
      DEMO_ACCESS_ENABLED: "true", DEMO_PASSWORD: "present", DEMO_SESSION_SECRET: "present", DEMO_ACCESS_VERSION: "v1", DEMO_SESSION_HOURS: "12",
      SUPABASE_URL: "https://synthetic.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service",
    }, fetcher);
    expect(result).toMatchObject({ status: "healthy", recorded: true });
    const requestBodies = fetcher.mock.calls.slice(1).map((call) => JSON.parse(String((call[1] as RequestInit).body)));
    expect(requestBodies).toEqual([
      { p_component: "database", p_status: "healthy", p_safe_reason: "database_reachable" },
      { p_component: "application", p_status: "healthy", p_safe_reason: "runtime_healthy" },
    ]);
    expect(JSON.stringify(requestBodies)).not.toMatch(/patient|email|name|clinical/i);
  });
});
