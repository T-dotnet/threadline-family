import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const migrationDir = join(process.cwd(), "supabase", "migrations");
const migrations = readdirSync(migrationDir).filter((name) => name.endsWith(".sql")).sort().map((name) => readFileSync(join(migrationDir, name), "utf8")).join("\n");
const worker = readFileSync(join(process.cwd(), "worker", "index.ts"), "utf8");
const phase75 = readFileSync(join(migrationDir, "20261126002800_phase75_external_participation_enforcement.sql"), "utf8");
const patientFix = readFileSync(join(migrationDir, "20261126002900_phase75_synthetic_patient_request_fix.sql"), "utf8");

describe("Phase 7.5 security and privacy invariants", () => {
  it("enables RLS for every public table declared by a migration", () => {
    const tables = [...migrations.matchAll(/create table(?: if not exists)? public\.([a-z0-9_]+)/gi)].map((match) => match[1]);
    expect(tables.length).toBeGreaterThan(30);
    const dynamicallyProtected = new Set([...migrations.matchAll(/foreach table_name in array array\[([^\]]+)\][\s\S]*?enable row level security/gi)]
      .flatMap((match) => [...match[1].matchAll(/'([a-z0-9_]+)'/gi)].map((entry) => entry[1])));
    const missing = [...new Set(tables)].filter((table) => !new RegExp(`alter table public\\.${table} enable row level security`, "i").test(migrations) && !dynamicallyProtected.has(table));
    expect(missing).toEqual([]);
  });

  it("pins an empty search path on every security definer function", () => {
    const functions = [...migrations.matchAll(/create(?: or replace)? function[\s\S]*?\$\$;/gi)].map((match) => match[0]).filter((sql) => /security definer/i.test(sql));
    expect(functions.length).toBeGreaterThan(40);
    expect(functions.filter((sql) => !/set search_path\s*=\s*''/i.test(sql))).toEqual([]);
  });

  it("requires server-side teacher notice acknowledgement and child assent context", () => {
    expect(phase75).toContain("participationNoticeAcknowledged");
    expect(phase75).toContain("assentConfirmed");
    expect(phase75).toContain("sharingAcknowledged");
    expect(phase75).toContain("using errcode = '42501'");
  });

  it("keeps the demonstrator private, non-indexed, non-cacheable and frame protected", () => {
    expect(worker).toContain('DEMO_ACCESS_ENABLED !== "true"');
    expect(worker).toContain('headers.set("Cache-Control", "private, no-store")');
    expect(worker).toContain('headers.set("X-Robots-Tag", "noindex, nofollow")');
    expect(worker).toContain('headers.set("X-Frame-Options", "DENY")');
    expect(worker).toContain("frame-ancestors 'none'");
    expect(worker).toContain('headers.set("Strict-Transport-Security"');
  });

  it("keeps Worker observability disabled for the restricted private deployment", () => {
    const config = readFileSync(join(process.cwd(), "wrangler.jsonc"), "utf8");
    expect(config).toContain('"observability": { "enabled": false');
    expect(config).toContain('"COMMUNICATION_MODE": "restricted_test"');
  });

  it("creates clinician synthetic-patient requests in the current governed lifecycle", () => {
    expect(patientFix).toContain("'pending'");
    expect(patientFix).toContain("instrument_definition_id");
    expect(patientFix).toContain("issued_at");
    expect(patientFix).toContain("created_by");
    expect(patientFix).not.toContain("'requested'");
  });
});
