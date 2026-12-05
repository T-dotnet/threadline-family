import { describe, expect, it } from "vitest";
import { handleNavigatorImport, matchNavigatorSubject } from "../worker/navigator-import";

describe("Navigator evidence transfer", () => {
  const patient = { given_name: "Priya", date_of_birth: "2016-05-14" };

  it("requires a full Monitor date of birth", () => {
    expect(matchNavigatorSubject({ ...patient, date_of_birth: null }, { firstName: "Priya", dobOrAge: "2016-05-14", schoolYear: "5" }, "2026-11-28T00:00:00Z"))
      .toEqual({ status: "blocked", reason: "monitor_date_of_birth_missing" });
  });

  it("blocks a different date of birth without override", () => {
    expect(matchNavigatorSubject(patient, { firstName: "Priya", dobOrAge: "2016-05-15", schoolYear: "5" }, "2026-11-28T00:00:00Z"))
      .toEqual({ status: "blocked", reason: "date_of_birth_mismatch" });
  });

  it("requires a reason for a name difference after the date matches", () => {
    expect(matchNavigatorSubject(patient, { firstName: "Priyá K", dobOrAge: "2016-05-14", schoolYear: "5" }, "2026-11-28T00:00:00Z"))
      .toEqual({ status: "name_confirmation_required", reason: "first_name_mismatch" });
  });

  it("matches normalised names and an exact date", () => {
    expect(matchNavigatorSubject(patient, { firstName: "  PRIYA ", dobOrAge: "2016-05-14", schoolYear: "5" }, "2026-11-28T00:00:00Z"))
      .toEqual({ status: "match", reason: "date_of_birth_and_name" });
  });

  it("keeps all routes unavailable when the flag is off", async () => {
    const response = await handleNavigatorImport(new Request("https://example.test/api/navigator-import/requests", { method: "POST" }), {}, "/api/navigator-import/requests");
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ code: "navigator_import_not_available" });
  });
});
