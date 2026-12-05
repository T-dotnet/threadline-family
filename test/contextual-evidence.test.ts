import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const migration = fs.readFileSync(path.join(root, "supabase", "migrations", "20261126002500_contextual_evidence_v1.sql"), "utf8");
const phase75f = fs.readFileSync(path.join(root, "supabase", "migrations", "20261127000800_phase75f_integrity_and_mbc.sql"), "utf8");

describe("contextual evidence governance", () => {
  it("implements all 15 approved contextual use cases", () => {
    const ids = [...migration.matchAll(/'UC-(\d{2})'/g)].map((match) => match[0]);
    for (let index = 1; index <= 15; index += 1) expect(ids).toContain(`'UC-${String(index).padStart(2, "0")}'`);
    expect((migration.match(/^\('uc-\d{2}-/gm) ?? []).length).toBe(15);
  });

  it("keeps private demonstrator content visibly governed", () => {
    expect(migration).toContain("'in_review'");
    expect(migration).toContain("demo_visible boolean not null default false");
    expect(migration).not.toContain("Expert review pending");
    expect(migration).toContain("must_not_say text[]");
    expect(migration).toContain("No direct product-effectiveness evidence for Monitor");
  });

  it("seeds the full expert review agenda without publishing answers", () => {
    expect((migration.match(/^\('CEQ-\d{2}'/gm) ?? []).length).toBe(17);
    expect(migration).toContain("'open',true");
  });

  it("preserves existing stable identifiers for reconciled sources", () => {
    for (const id of ["dundee-2015", "admire-2024", "admire-2026", "swan-phenx", "wfirs-p", "rcads-25-method", "cgi-1976"]) expect(migration).toContain(`'${id}'`);
    expect(migration).toContain('"aliasApplied":"dundee-2015"');
  });

  it("encodes the permanent interpretation boundaries", () => {
    for (const phrase of [
      "do not determine an expected path for an individual child",
      "does not classify a value or provide reassurance",
      "do not prove that treatment caused a subsequent change",
      "does not guarantee completeness, quality or improved outcomes",
    ]) expect(migration).toContain(phrase);
  });

  it("keeps contextual wording aligned with Phase 7.5F factual views", () => {
    expect(phase75f).toContain("withholds historical centiles unless a verified server-controlled calculation");
    expect(phase75f).toContain("displays medication context for each observation date");
    expect(phase75f).toContain("Review status remains in_review");
  });
});
