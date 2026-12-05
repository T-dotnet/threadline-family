import { afterEach, describe, expect, it, vi } from "vitest";
import { localCalendarDate, localDateAfterDays } from "../src/domain/calendar-date";

afterEach(() => vi.unstubAllEnvs());
describe("Local form calendar dates", () => {
  it("keeps the Australian calendar day just after local midnight", () => {
    vi.stubEnv("TZ", "Australia/Adelaide");
    const value = new Date("2026-12-02T00:30:00+10:30");
    expect(value.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(localCalendarDate(value)).toBe("2026-12-02");
    expect(localDateAfterDays(7, value)).toBe("2026-12-09");
  });
  it("keeps the local day near midnight west of UTC and crosses months correctly", () => {
    vi.stubEnv("TZ", "America/Los_Angeles");
    const value = new Date("2026-11-30T23:30:00-08:00");
    expect(value.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(localCalendarDate(value)).toBe("2026-11-30");
    expect(localDateAfterDays(7, value)).toBe("2026-12-07");
  });
});
